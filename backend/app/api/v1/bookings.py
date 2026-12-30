import asyncio
from collections import defaultdict
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import enforce_counter_scope, get_current_user, write_audit_log
from app.api.v1.ws import ws_manager
from app.core.database import get_db
from app.core.qr_sign import get_public_key_b64, sign_ticket_payload, verify_ticket_signature
from app.models.auth import User
from app.models.booking import Booking, BookingSeat, Payment, Trip
from app.models.fleet import BusSeat, BusType
from app.models.master import DiscountPolicy, FareChart, FareRule, Route

router = APIRouter(prefix="/bookings", tags=["bookings"])

DEFAULT_HOLD_MINUTES = 10
ACTIVE_SEAT_STATUSES = {"HELD", "PHONE_HOLD", "CONFIRMED"}
_trip_locks: dict[uuid.UUID, asyncio.Lock] = defaultdict(asyncio.Lock)


def segments_overlap(a: tuple[int, int], b: tuple[int, int]) -> bool:
    return a[0] < b[1] and b[0] < a[1]


async def expire_stale_holds(db: AsyncSession, trip_id: uuid.UUID) -> bool:
    """Expire stale HELD and PHONE_HOLD bookings in the same transaction before inserting."""
    now = datetime.now(timezone.utc)
    stale_bookings = (
        await db.execute(
            select(Booking).where(
                Booking.trip_id == trip_id,
                Booking.status.in_(["HELD", "PHONE_HOLD"]),
                Booking.hold_expires_at.is_not(None),
                Booking.hold_expires_at <= now,
            )
        )
    ).scalars().all()

    if not stale_bookings:
        return False
    stale_ids = [b.id for b in stale_bookings]
    for b in stale_bookings:
        b.status = "EXPIRED"

    seats = (
        await db.execute(select(BookingSeat).where(BookingSeat.booking_id.in_(stale_ids)))
    ).scalars().all()
    for s in seats:
        s.status = "RELEASED"
    return True


class HoldRequest(BaseModel):
    trip_id: uuid.UUID
    seat_ids: list[uuid.UUID]
    from_stop_seq: int
    to_stop_seq: int
    passenger_name: str
    passenger_phone: str
    hold_type: str = "HELD"  # HELD | PHONE_HOLD
    counter_id: uuid.UUID | None = None
    idempotency_key: str | None = None


class ConfirmBookingRequest(BaseModel):
    discount_poisha: int = 0
    discount_reason: str | None = None
    payment_provider: str = "CASH"  # CASH | BKASH | NAGAD | CARD
    idempotency_key: str


@router.get("")
async def list_bookings(
    limit: int = 50,
    actor: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Booking).order_by(Booking.created_at.desc()).limit(min(limit, 200))
    actor_roles = {r.code for r in actor.roles}
    if actor_roles.intersection({"counter_manager", "booking_clerk"}) and not actor_roles.intersection({"super_admin", "ops_manager"}):
        if actor.counter_id:
            stmt = stmt.where(Booking.counter_id == actor.counter_id)
    rows = (await db.execute(stmt)).scalars().all()
    trips = {t.id: t for t in (await db.execute(select(Trip))).scalars().all()}
    routes = {r.id: r for r in (await db.execute(select(Route))).scalars().all()}
    out = []
    for b in rows:
        t = trips.get(b.trip_id)
        rt = routes.get(t.route_id) if t else None
        out.append(
            {
                "id": str(b.id),
                "pnr_code": b.pnr_code,
                "trip_id": str(b.trip_id),
                "route_name": rt.name if rt else "",
                "passenger_name": b.passenger_name,
                "passenger_phone": b.passenger_phone,
                "status": b.status,
                "total_poisha": b.total_poisha,
                "created_at": b.created_at.isoformat(),
            }
        )
    return out


@router.get("/qr-public-key")
async def qr_public_key():
    return {"algorithm": "Ed25519", "public_key": get_public_key_b64()}


@router.get("/trips/{trip_id}/seats")
async def get_trip_seat_map(
    trip_id: uuid.UUID,
    from_stop_seq: int = 1,
    to_stop_seq: int = 99,
    _: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    expired_any = await expire_stale_holds(db, trip_id)
    if expired_any:
        await db.commit()

    trip = (await db.execute(select(Trip).where(Trip.id == trip_id))).scalar_one_or_none()
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")

    bt = (await db.execute(select(BusType).where(BusType.id == trip.bus_type_id))).scalar_one_or_none()
    bus_class = bt.bus_class if bt else "NON_AC"
    fare_row = (
        await db.execute(
            select(FareRule, FareChart)
            .join(FareChart, FareRule.fare_chart_id == FareChart.id)
            .where(
                FareChart.is_active.is_(True),
                FareChart.effective_from <= trip.service_date,
                FareChart.effective_to >= trip.service_date,
                FareRule.route_id == trip.route_id,
                FareRule.from_stop_seq == from_stop_seq,
                FareRule.to_stop_seq == to_stop_seq,
                FareRule.bus_class == bus_class,
            )
            .order_by(FareChart.priority.desc())
            .limit(1)
        )
    ).first()
    seat_fare_poisha = fare_row[0].fare_poisha if fare_row else 50000

    all_seats = (
        await db.execute(
            select(BusSeat).where(BusSeat.bus_type_id == trip.bus_type_id).order_by(BusSeat.deck, BusSeat.row_no, BusSeat.col_no)
        )
    ).scalars().all()

    booked = (
        await db.execute(
            select(BookingSeat).where(
                BookingSeat.trip_id == trip_id,
                BookingSeat.status.in_(list(ACTIVE_SEAT_STATUSES)),
            )
        )
    ).scalars().all()

    req_seg = (from_stop_seq, to_stop_seq)
    out = []
    for seat in all_seats:
        seat_bookings = [bs for bs in booked if bs.seat_id == seat.id]
        overlapping = [bs for bs in seat_bookings if segments_overlap(bs.segment, req_seg)]
        if overlapping:
            # Highest priority state
            st = "SOLD" if any(o.status == "CONFIRMED" for o in overlapping) else "HELD"
        elif seat_bookings:
            st = "PARTIAL"
        else:
            st = "AVAILABLE"
        out.append(
            {
                "seat_id": str(seat.id),
                "seat_label": seat.seat_label,
                "deck": seat.deck,
                "row_no": seat.row_no,
                "col_no": seat.col_no,
                "seat_type": seat.seat_type,
                "state": st,
            }
        )
    return {"trip_id": str(trip.id), "fare_poisha": seat_fare_poisha, "seats": out}


@router.post("/hold", status_code=status.HTTP_201_CREATED)
async def hold_seats(
    body: HoldRequest,
    actor: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if body.from_stop_seq >= body.to_stop_seq:
        raise HTTPException(status_code=400, detail="Invalid stop segment")
    if not body.seat_ids:
        raise HTTPException(status_code=400, detail="At least one seat must be selected")

    counter_id = body.counter_id or actor.counter_id
    enforce_counter_scope(actor, counter_id)

    if body.idempotency_key:
        existing = (
            await db.execute(select(Booking).where(Booking.idempotency_key == body.idempotency_key))
        ).scalar_one_or_none()
        if existing:
            return {"booking_id": str(existing.id), "pnr_code": existing.pnr_code, "status": existing.status}

    await expire_stale_holds(db, body.trip_id)

    async with _trip_locks[body.trip_id]:
        trip = (await db.execute(select(Trip).where(Trip.id == body.trip_id))).scalar_one_or_none()
        if not trip:
            raise HTTPException(status_code=404, detail="Trip not found")

        # Lookup segment fare (fallback to 50000 poisha if no rule configured yet)
        fare_row = (
            await db.execute(
                select(FareRule, FareChart)
                .join(FareChart, FareRule.fare_chart_id == FareChart.id)
                .where(
                    FareChart.is_active.is_(True),
                    FareChart.effective_from <= trip.service_date,
                    FareChart.effective_to >= trip.service_date,
                    FareRule.route_id == trip.route_id,
                    FareRule.from_stop_seq == body.from_stop_seq,
                    FareRule.to_stop_seq == body.to_stop_seq,
                )
                .order_by(FareChart.priority.desc())
                .limit(1)
            )
        ).first()
        seat_fare = fare_row[0].fare_poisha if fare_row else 50000

        # App-level segment overlap check (backed by PostgreSQL EXCLUDE USING gist in prod)
        req_seg = (body.from_stop_seq, body.to_stop_seq)
        active_rows = (
            await db.execute(
                select(BookingSeat).where(
                    BookingSeat.trip_id == body.trip_id,
                    BookingSeat.seat_id.in_(body.seat_ids),
                    BookingSeat.status.in_(list(ACTIVE_SEAT_STATUSES)),
                )
            )
        ).scalars().all()
        for r in active_rows:
            if segments_overlap(r.segment, req_seg):
                raise HTTPException(status_code=409, detail="One or more seats already held or sold for this segment")

        now = datetime.now(timezone.utc)
        if body.hold_type == "PHONE_HOLD":
            dep = trip.departure_utc.replace(tzinfo=timezone.utc) if trip.departure_utc.tzinfo is None else trip.departure_utc
            expires_at = min(now + timedelta(minutes=30), dep - timedelta(minutes=30))
            if expires_at <= now:
                expires_at = now + timedelta(minutes=DEFAULT_HOLD_MINUTES)
        else:
            expires_at = now + timedelta(minutes=DEFAULT_HOLD_MINUTES)

        pnr = f"DL{secrets.token_hex(4).upper()}"
        subtotal = seat_fare * len(body.seat_ids)
        booking = Booking(
            pnr_code=pnr,
            trip_id=body.trip_id,
            counter_id=counter_id,
            booked_by=actor.id,
            passenger_name=body.passenger_name,
            passenger_phone=body.passenger_phone,
            from_stop_seq=body.from_stop_seq,
            to_stop_seq=body.to_stop_seq,
            status=body.hold_type,
            subtotal_poisha=subtotal,
            discount_poisha=0,
            total_poisha=subtotal,
            hold_expires_at=expires_at,
            idempotency_key=body.idempotency_key,
        )
        db.add(booking)
        await db.flush()

        for sid in body.seat_ids:
            db.add(
                BookingSeat(
                    booking_id=booking.id,
                    trip_id=body.trip_id,
                    seat_id=sid,
                    segment=req_seg,
                    status=body.hold_type,
                    fare_poisha=seat_fare,
                )
            )

        try:
            await db.commit()
        except IntegrityError:
            await db.rollback()
            raise HTTPException(status_code=409, detail="Seat conflict detected by database constraint")

    await ws_manager.broadcast_trip(str(body.trip_id), {"type": "SEAT_UPDATE", "trip_id": str(body.trip_id)})
    return {
        "booking_id": str(booking.id),
        "pnr_code": booking.pnr_code,
        "status": booking.status,
        "total_poisha": booking.total_poisha,
        "hold_expires_at": expires_at.isoformat(),
    }


@router.post("/{booking_id}/confirm")
async def confirm_booking(
    booking_id: uuid.UUID,
    body: ConfirmBookingRequest,
    request: Request,
    actor: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    booking = (await db.execute(select(Booking).where(Booking.id == booking_id))).scalar_one_or_none()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    enforce_counter_scope(actor, booking.counter_id)

    if booking.status == "CONFIRMED":
        return {"pnr_code": booking.pnr_code, "status": "CONFIRMED", "qr_signature": booking.qr_signature}
    if booking.status not in {"HELD", "PHONE_HOLD"}:
        raise HTTPException(status_code=400, detail=f"Cannot confirm booking in status {booking.status}")

    # Discount policy check
    if body.discount_poisha > 0:
        actor_roles = [r.code for r in actor.roles]
        if "super_admin" not in actor_roles and "ops_manager" not in actor_roles:
            policies = (
                await db.execute(select(DiscountPolicy).where(DiscountPolicy.role_code.in_(actor_roles)))
            ).scalars().all()
            max_amt = max((p.max_amount_poisha for p in policies), default=0)
            if body.discount_poisha > max_amt:
                raise HTTPException(status_code=403, detail="Discount exceeds role limit")

    total = max(0, booking.subtotal_poisha - body.discount_poisha)
    booking.discount_poisha = body.discount_poisha
    booking.discount_reason = body.discount_reason
    booking.total_poisha = total
    booking.status = "CONFIRMED"
    booking.hold_expires_at = None

    qr_payload = {
        "pnr": booking.pnr_code,
        "trip_id": str(booking.trip_id),
        "from": booking.from_stop_seq,
        "to": booking.to_stop_seq,
        "total": total,
    }
    booking.qr_signature = sign_ticket_payload(qr_payload)

    seats = (await db.execute(select(BookingSeat).where(BookingSeat.booking_id == booking.id))).scalars().all()
    for s in seats:
        s.status = "CONFIRMED"

    existing_pay = (
        await db.execute(select(Payment).where(Payment.idempotency_key == body.idempotency_key))
    ).scalar_one_or_none()
    if not existing_pay:
        db.add(
            Payment(
                booking_id=booking.id,
                counter_id=booking.counter_id,
                provider=body.payment_provider,
                amount_poisha=total,
                status="SUCCEEDED",
                idempotency_key=body.idempotency_key,
            )
        )

    await write_audit_log(
        db,
        actor_id=actor.id,
        action="BOOKING_CONFIRMED",
        entity_type="booking",
        entity_id=str(booking.id),
        after_json={"pnr": booking.pnr_code, "total_poisha": total, "discount_poisha": body.discount_poisha},
        request=request,
    )
    await db.commit()
    await ws_manager.broadcast_trip(str(booking.trip_id), {"type": "SEAT_UPDATE", "trip_id": str(booking.trip_id)})

    return {
        "booking_id": str(booking.id),
        "pnr_code": booking.pnr_code,
        "status": booking.status,
        "total_poisha": booking.total_poisha,
        "qr_payload": qr_payload,
        "qr_signature": booking.qr_signature,
    }


@router.post("/{pnr_code}/reprint")
async def log_ticket_reprint(
    pnr_code: str,
    request: Request,
    actor: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    booking = (await db.execute(select(Booking).where(Booking.pnr_code == pnr_code))).scalar_one_or_none()
    if not booking:
        raise HTTPException(status_code=404, detail="Ticket not found")
    booking.reprint_count += 1
    await write_audit_log(
        db,
        actor_id=actor.id,
        action="TICKET_REPRINTED",
        entity_type="booking",
        entity_id=str(booking.id),
        after_json={"pnr_code": pnr_code, "reprint_count": booking.reprint_count},
        request=request,
    )
    await db.commit()
    return {"pnr_code": pnr_code, "reprint_count": booking.reprint_count, "is_duplicate": True}


class VerifyQrRequest(BaseModel):
    payload: dict
    signature: str


@router.post("/verify-qr")
async def verify_qr(body: VerifyQrRequest):
    valid = verify_ticket_signature(body.payload, body.signature)
    return {"valid": valid, "pnr": body.payload.get("pnr")}
