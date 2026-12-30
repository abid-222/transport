import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import enforce_counter_scope, get_current_user, require_roles, write_audit_log
from app.core.config import get_settings
from app.core.database import get_db
from app.models.auth import User
from app.models.booking import Booking, BookingSeat, Payment, Refund, Trip
from app.models.finance import CounterShift, PettyCashRequest, ShiftDiscrepancy
from app.services.payments import get_payment_adapter

router = APIRouter(prefix="/finance", tags=["payments-refunds-shifts"])


def calculate_refund_poisha(
    paid_poisha: int,
    hours_before_departure: float,
    reason_type: str,
    downgrade_diff_poisha: int = 0,
) -> tuple[int, int]:
    """Return (refund_poisha, retained_fee_poisha)."""
    if reason_type in {"COMPANY_CANCEL", "MERGE", "DELAY_3H"}:
        return paid_poisha, 0
    if reason_type == "DOWNGRADE":
        diff = max(0, min(paid_poisha, downgrade_diff_poisha))
        return diff, 0
    # Passenger cancel tiers
    if hours_before_departure > 24.0:
        pct = 90
    elif hours_before_departure > 12.0:
        pct = 75
    elif hours_before_departure >= 6.0:
        pct = 50
    else:
        pct = 0
    refund = (paid_poisha * pct) // 100
    return refund, paid_poisha - refund


class GatewayChargeRequest(BaseModel):
    booking_id: uuid.UUID
    provider: str
    amount_poisha: int
    idempotency_key: str
    simulate: str = "success"


class RefundRequest(BaseModel):
    booking_id: uuid.UUID
    reason_type: str = "PASSENGER_CANCEL"  # PASSENGER_CANCEL | COMPANY_CANCEL | MERGE | DOWNGRADE | DELAY_3H
    downgrade_diff_poisha: int = 0
    refund_method: str = "CASH"
    shift_id: uuid.UUID | None = None


class OpenShiftRequest(BaseModel):
    counter_id: uuid.UUID
    opening_cash_poisha: int


class PettyCashCreate(BaseModel):
    shift_id: uuid.UUID
    amount_poisha: int
    purpose: str
    receipt_file_id: uuid.UUID | None = None


class CloseShiftRequest(BaseModel):
    actual_cash_poisha: int
    explanation: str | None = None


@router.post("/payments/charge")
async def charge_gateway(
    body: GatewayChargeRequest,
    actor: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    existing = (
        await db.execute(select(Payment).where(Payment.idempotency_key == body.idempotency_key))
    ).scalar_one_or_none()
    if existing:
        return {
            "id": str(existing.id),
            "status": existing.status,
            "external_ref": existing.external_ref,
            "idempotent_replay": True,
        }

    adapter = get_payment_adapter(body.provider)
    res = adapter.charge(body.amount_poisha, body.idempotency_key, simulate=body.simulate)
    pay = Payment(
        booking_id=body.booking_id,
        counter_id=actor.counter_id,
        provider=body.provider.upper(),
        amount_poisha=body.amount_poisha,
        status=res.status,
        external_ref=res.external_ref,
        idempotency_key=body.idempotency_key,
        raw_payload={"settled_amount_poisha": res.settled_amount_poisha, "message": res.message},
    )
    db.add(pay)
    await db.commit()
    return {"id": str(pay.id), "status": pay.status, "external_ref": pay.external_ref, "idempotent_replay": False}


@router.post("/payments/webhook/{provider}")
async def payment_webhook(
    provider: str,
    request: Request,
    x_webhook_signature: str = Header(default=""),
    db: AsyncSession = Depends(get_db),
):
    raw = await request.body()
    adapter = get_payment_adapter(provider)
    secret = get_settings().SECRET_KEY
    if not adapter.verify_webhook_signature(raw, x_webhook_signature, secret):
        raise HTTPException(status_code=401, detail="Invalid webhook signature")

    payload = await request.json()
    idem_key = payload["idempotency_key"]
    expected_amount = int(payload["amount_poisha"])

    existing = (await db.execute(select(Payment).where(Payment.idempotency_key == idem_key))).scalar_one_or_none()
    if existing:
        return {"status": "duplicate_ignored", "payment_id": str(existing.id)}

    status_val = "SUCCEEDED"
    if int(payload.get("paid_poisha", expected_amount)) != expected_amount:
        status_val = "RECONCILE_MISMATCH"

    pay = Payment(
        booking_id=uuid.UUID(payload["booking_id"]) if payload.get("booking_id") else None,
        provider=provider.upper(),
        amount_poisha=expected_amount,
        status=status_val,
        external_ref=payload.get("external_ref"),
        idempotency_key=idem_key,
        raw_payload=payload,
    )
    db.add(pay)
    await db.commit()
    return {"status": status_val, "payment_id": str(pay.id)}


@router.post("/refunds", status_code=status.HTTP_201_CREATED)
async def process_refund(
    body: RefundRequest,
    request: Request,
    actor: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    booking = (await db.execute(select(Booking).where(Booking.id == body.booking_id))).scalar_one_or_none()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    enforce_counter_scope(actor, booking.counter_id)
    if booking.status in {"CANCELLED", "REFUNDED"}:
        raise HTTPException(status_code=400, detail="Booking already cancelled/refunded")

    trip = (await db.execute(select(Trip).where(Trip.id == booking.trip_id))).scalar_one()
    dep = trip.departure_utc.replace(tzinfo=timezone.utc) if trip.departure_utc.tzinfo is None else trip.departure_utc
    hours_left = (dep - datetime.now(timezone.utc)).total_seconds() / 3600.0

    refund_amt, retained_fee = calculate_refund_poisha(
        booking.total_poisha,
        hours_left,
        body.reason_type,
        body.downgrade_diff_poisha,
    )

    if body.reason_type != "DOWNGRADE":
        booking.status = "REFUNDED" if refund_amt > 0 else "CANCELLED"
        seats = (await db.execute(select(BookingSeat).where(BookingSeat.booking_id == booking.id))).scalars().all()
        for s in seats:
            s.status = "CANCELLED"

    refund = Refund(
        booking_id=booking.id,
        amount_poisha=refund_amt,
        retained_fee_poisha=retained_fee,
        reason_type=body.reason_type,
        approved_by=actor.id,
        refund_method=body.refund_method,
        shift_id=body.shift_id,
    )
    db.add(refund)
    await write_audit_log(
        db,
        actor_id=actor.id,
        action="BOOKING_REFUNDED",
        entity_type="booking",
        entity_id=str(booking.id),
        reason=body.reason_type,
        after_json={"refund_poisha": refund_amt, "retained_fee_poisha": retained_fee},
        request=request,
    )
    await db.commit()
    return {
        "refund_id": str(refund.id),
        "refund_poisha": refund_amt,
        "retained_fee_poisha": retained_fee,
        "booking_status": booking.status,
    }


@router.get("/shifts")
async def list_shifts(
    actor: User = Depends(require_roles("counter_manager", "booking_clerk", "accounts", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(CounterShift).order_by(CounterShift.opened_at.desc()).limit(50)
    actor_roles = {r.code for r in actor.roles}
    if actor_roles.intersection({"counter_manager", "booking_clerk"}) and not actor_roles.intersection({"super_admin", "ops_manager", "accounts"}):
        if actor.counter_id:
            stmt = stmt.where(CounterShift.counter_id == actor.counter_id)
    rows = (await db.execute(stmt)).scalars().all()
    return [
        {
            "id": str(s.id),
            "counter_id": str(s.counter_id),
            "opened_at": s.opened_at.isoformat(),
            "opening_cash_poisha": s.opening_cash_poisha,
            "expected_cash_poisha": s.expected_cash_poisha,
            "actual_cash_poisha": s.actual_cash_poisha,
            "status": s.status,
        }
        for s in rows
    ]


@router.post("/shifts/open", status_code=status.HTTP_201_CREATED)
async def open_counter_shift(
    body: OpenShiftRequest,
    actor: User = Depends(require_roles("counter_manager", "booking_clerk")),
    db: AsyncSession = Depends(get_db),
):
    enforce_counter_scope(actor, body.counter_id)
    shift = CounterShift(
        counter_id=body.counter_id,
        user_id=actor.id,
        opened_at=datetime.now(timezone.utc),
        opening_cash_poisha=body.opening_cash_poisha,
        expected_cash_poisha=body.opening_cash_poisha,
        status="OPEN",
    )
    db.add(shift)
    await db.commit()
    return {"shift_id": str(shift.id), "status": shift.status}


@router.get("/shifts/petty-cash")
async def list_petty_cash(_: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(PettyCashRequest).order_by(PettyCashRequest.created_at.desc()).limit(50))).scalars().all()
    return [
        {
            "id": str(p.id),
            "shift_id": str(p.shift_id),
            "amount_poisha": p.amount_poisha,
            "purpose": p.purpose,
            "status": p.status,
        }
        for p in rows
    ]


@router.post("/shifts/petty-cash", status_code=status.HTTP_201_CREATED)
async def create_petty_cash(
    body: PettyCashCreate,
    actor: User = Depends(require_roles("counter_manager", "booking_clerk")),
    db: AsyncSession = Depends(get_db),
):
    shift = (await db.execute(select(CounterShift).where(CounterShift.id == body.shift_id))).scalar_one_or_none()
    if not shift or shift.status != "OPEN":
        raise HTTPException(status_code=400, detail="Shift is not open")
    pc = PettyCashRequest(
        shift_id=shift.id,
        counter_id=shift.counter_id,
        amount_poisha=body.amount_poisha,
        purpose=body.purpose,
        receipt_file_id=body.receipt_file_id,
        status="PENDING",
    )
    db.add(pc)
    await db.commit()
    return {"id": str(pc.id), "status": pc.status}


@router.post("/shifts/petty-cash/{pc_id}/approve")
async def approve_petty_cash(
    pc_id: uuid.UUID,
    actor: User = Depends(require_roles("counter_manager", "ops_manager", "accounts")),
    db: AsyncSession = Depends(get_db),
):
    pc = (await db.execute(select(PettyCashRequest).where(PettyCashRequest.id == pc_id))).scalar_one_or_none()
    if not pc:
        raise HTTPException(status_code=404, detail="Petty cash request not found")
    pc.status = "APPROVED"
    pc.approved_by = actor.id
    await db.commit()
    return {"id": str(pc.id), "status": "APPROVED"}


@router.post("/shifts/{shift_id}/close")
async def close_shift(
    shift_id: uuid.UUID,
    body: CloseShiftRequest,
    actor: User = Depends(require_roles("counter_manager", "booking_clerk")),
    db: AsyncSession = Depends(get_db),
):
    shift = (await db.execute(select(CounterShift).where(CounterShift.id == shift_id))).scalar_one_or_none()
    if not shift or shift.status != "OPEN":
        raise HTTPException(status_code=400, detail="Shift not found or not open")

    cash_sales = sum(
        p.amount_poisha
        for p in (
            await db.execute(
                select(Payment).where(
                    Payment.shift_id == shift.id,
                    Payment.provider == "CASH",
                    Payment.status == "SUCCEEDED",
                )
            )
        ).scalars().all()
    )
    cash_refunds = sum(
        r.amount_poisha
        for r in (
            await db.execute(
                select(Refund).where(Refund.shift_id == shift.id, Refund.refund_method == "CASH")
            )
        ).scalars().all()
    )
    approved_petty = sum(
        pc.amount_poisha
        for pc in (
            await db.execute(
                select(PettyCashRequest).where(
                    PettyCashRequest.shift_id == shift.id,
                    PettyCashRequest.status == "APPROVED",
                )
            )
        ).scalars().all()
    )

    expected = shift.opening_cash_poisha + cash_sales - cash_refunds - approved_petty
    shift.expected_cash_poisha = expected
    shift.actual_cash_poisha = body.actual_cash_poisha
    shift.status = "PENDING_APPROVAL"
    shift.closed_at = datetime.now(timezone.utc)

    discrepancy_id = None
    if body.actual_cash_poisha != expected:
        disc = ShiftDiscrepancy(
            shift_id=shift.id,
            expected_poisha=expected,
            actual_poisha=body.actual_cash_poisha,
            diff_poisha=body.actual_cash_poisha - expected,
            explanation=body.explanation,
            status="OPEN",
        )
        db.add(disc)
        await db.flush()
        discrepancy_id = str(disc.id)

    await db.commit()
    return {
        "shift_id": str(shift.id),
        "expected_cash_poisha": expected,
        "actual_cash_poisha": body.actual_cash_poisha,
        "status": shift.status,
        "discrepancy_id": discrepancy_id,
    }


@router.post("/shifts/{shift_id}/approve-close")
async def approve_shift_close(
    shift_id: uuid.UUID,
    request: Request,
    actor: User = Depends(require_roles("counter_manager", "ops_manager", "accounts")),
    db: AsyncSession = Depends(get_db),
):
    shift = (await db.execute(select(CounterShift).where(CounterShift.id == shift_id))).scalar_one_or_none()
    if not shift or shift.status != "PENDING_APPROVAL":
        raise HTTPException(status_code=400, detail="Shift must be PENDING_APPROVAL")
    shift.status = "CLOSED"
    discs = (
        await db.execute(select(ShiftDiscrepancy).where(ShiftDiscrepancy.shift_id == shift.id, ShiftDiscrepancy.status == "OPEN"))
    ).scalars().all()
    for d in discs:
        d.status = "RESOLVED"
        d.resolved_by = actor.id
    await write_audit_log(
        db,
        actor_id=actor.id,
        action="SHIFT_CLOSED_LOCKED",
        entity_type="counter_shift",
        entity_id=str(shift.id),
        after_json={"expected": shift.expected_cash_poisha, "actual": shift.actual_cash_poisha},
        request=request,
    )
    await db.commit()
    return {"shift_id": str(shift.id), "status": "CLOSED"}
