import uuid
from datetime import date, datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_roles
from app.core.database import get_db
from app.core.qr_sign import get_public_key_b64
from app.models.auth import User
from app.models.booking import Booking, Trip
from app.models.master import Route, Terminal
from app.models.ops import BoardingMark, CheckerLog, DepartureSerial, Waybill

router = APIRouter(prefix="/ops", tags=["field-ops"])


class LinemanSerialRequest(BaseModel):
    trip_id: uuid.UUID
    terminal_id: uuid.UUID
    serial_no: int
    bay_no: str | None = None
    actual_arrival_utc: datetime | None = None
    actual_departure_utc: datetime | None = None
    delay_minutes: int = 0
    idempotency_key: str


class BoardingMarkRequest(BaseModel):
    booking_id: uuid.UUID
    trip_id: uuid.UUID
    stop_seq: int
    boarded: bool = True
    idempotency_key: str


class WaybillCreate(BaseModel):
    trip_id: uuid.UUID
    stop_seq: int
    passenger_count: int
    cash_collected_poisha: int = 0


class CheckerLogCreate(BaseModel):
    trip_id: uuid.UUID
    stop_seq: int = 1
    tickets_checked: int
    irregularities_found: int = 0
    notes: str | None = None
    photo_file_id: uuid.UUID | None = None
    is_provisional: bool = False
    idempotency_key: str


@router.get("/today")
async def get_today_ops_bundle(
    service_date: date | None = None,
    _: User = Depends(require_roles("lineman", "supervisor", "checker", "central_dispatcher", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    target_date = service_date or datetime.now(timezone.utc).date()
    trips = (await db.execute(select(Trip).where(Trip.service_date == target_date))).scalars().all()
    trip_ids = [t.id for t in trips]
    bookings = []
    if trip_ids:
        bookings = (
            await db.execute(
                select(Booking).where(Booking.trip_id.in_(trip_ids), Booking.status == "CONFIRMED")
            )
        ).scalars().all()

    routes = {r.id: r for r in (await db.execute(select(Route))).scalars().all()}
    terminals = {tm.id: tm for tm in (await db.execute(select(Terminal))).scalars().all()}

    return {
        "service_date": target_date.isoformat(),
        "qr_public_key": get_public_key_b64(),
        "trips": [
            {
                "id": str(t.id),
                "route_id": str(t.route_id),
                "route_name": routes[t.route_id].name if t.route_id in routes else "Route",
                "origin_terminal_id": str(routes[t.route_id].origin_terminal_id) if t.route_id in routes else None,
                "origin_terminal_name": (
                    terminals[routes[t.route_id].origin_terminal_id].name
                    if t.route_id in routes and routes[t.route_id].origin_terminal_id in terminals
                    else "Terminal"
                ),
                "departure_utc": t.departure_utc.isoformat(),
                "status": t.status,
                "bay_no": t.bay_no,
                "serial_no": t.serial_no,
            }
            for t in trips
        ],
        "manifest": [
            {
                "booking_id": str(b.id),
                "pnr_code": b.pnr_code,
                "trip_id": str(b.trip_id),
                "passenger_name": b.passenger_name,
                "passenger_phone": b.passenger_phone,
                "from_stop_seq": b.from_stop_seq,
                "to_stop_seq": b.to_stop_seq,
            }
            for b in bookings
        ],
    }


@router.post("/lineman/serial", status_code=status.HTTP_201_CREATED)
async def record_departure_serial(
    body: LinemanSerialRequest,
    actor: User = Depends(require_roles("lineman", "central_dispatcher", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    existing = (
        await db.execute(select(DepartureSerial).where(DepartureSerial.idempotency_key == body.idempotency_key))
    ).scalar_one_or_none()
    if existing:
        return {"id": str(existing.id), "idempotent_replay": True}

    trip = (await db.execute(select(Trip).where(Trip.id == body.trip_id))).scalar_one_or_none()
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")

    if trip.serial_no is not None and trip.serial_no != body.serial_no:
        raise HTTPException(
            status_code=409,
            detail=f"Conflict: trip already has serial #{trip.serial_no}; resolve manually",
        )

    trip.serial_no = body.serial_no
    trip.bay_no = body.bay_no
    if body.actual_departure_utc:
        trip.status = "DEPARTED"

    rec = DepartureSerial(
        trip_id=body.trip_id,
        terminal_id=body.terminal_id,
        serial_no=body.serial_no,
        bay_no=body.bay_no,
        actual_arrival_utc=body.actual_arrival_utc,
        actual_departure_utc=body.actual_departure_utc,
        delay_minutes=body.delay_minutes,
        recorded_by=actor.id,
        idempotency_key=body.idempotency_key,
    )
    db.add(rec)
    await db.commit()
    return {"id": str(rec.id), "serial_no": rec.serial_no, "idempotent_replay": False}


@router.post("/supervisor/boarding", status_code=status.HTTP_201_CREATED)
async def mark_boarding(
    body: BoardingMarkRequest,
    actor: User = Depends(require_roles("supervisor", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    existing = (
        await db.execute(select(BoardingMark).where(BoardingMark.idempotency_key == body.idempotency_key))
    ).scalar_one_or_none()
    if existing:
        return {"id": str(existing.id), "idempotent_replay": True}

    mark = BoardingMark(
        booking_id=body.booking_id,
        trip_id=body.trip_id,
        stop_seq=body.stop_seq,
        boarded=body.boarded,
        marked_by=actor.id,
        idempotency_key=body.idempotency_key,
    )
    db.add(mark)
    await db.commit()
    return {"id": str(mark.id), "boarded": mark.boarded, "idempotent_replay": False}


@router.post("/supervisor/waybill", status_code=status.HTTP_201_CREATED)
async def create_waybill(
    body: WaybillCreate,
    actor: User = Depends(require_roles("supervisor", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    wb = Waybill(**body.model_dump(), generated_by=actor.id)
    db.add(wb)
    await db.commit()
    return {"id": str(wb.id), "stop_seq": wb.stop_seq, "passenger_count": wb.passenger_count}


@router.get("/checker/logs")
async def list_checker_logs(
    _: User = Depends(require_roles("checker", "ops_manager", "central_dispatcher")),
    db: AsyncSession = Depends(get_db),
):
    rows = (await db.execute(select(CheckerLog).order_by(CheckerLog.created_at.desc()).limit(50))).scalars().all()
    return [
        {
            "id": str(l.id),
            "trip_id": str(l.trip_id),
            "stop_seq": l.stop_seq,
            "tickets_checked": l.tickets_checked,
            "irregularities_found": l.irregularities_found,
            "notes": l.notes,
            "is_provisional": l.is_provisional,
            "created_at": l.created_at.isoformat(),
        }
        for l in rows
    ]


@router.post("/checker/log", status_code=status.HTTP_201_CREATED)
async def create_checker_log(
    body: CheckerLogCreate,
    actor: User = Depends(require_roles("checker", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    existing = (
        await db.execute(select(CheckerLog).where(CheckerLog.idempotency_key == body.idempotency_key))
    ).scalar_one_or_none()
    if existing:
        return {"id": str(existing.id), "idempotent_replay": True}

    log = CheckerLog(**body.model_dump(), checker_id=actor.id)
    db.add(log)
    await db.commit()
    return {"id": str(log.id), "is_provisional": log.is_provisional, "idempotent_replay": False}
