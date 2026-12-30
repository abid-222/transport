import hashlib
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import enforce_counter_scope, get_current_user, require_roles, write_audit_log
from app.core.database import get_db
from app.core.qr_sign import sign_ticket_payload
from app.models.auth import User
from app.models.booking import Booking, BookingSeat, Payment, Trip
from app.models.finance import WorkshopJobCard
from app.models.ops import (
    BusSwap,
    Complaint,
    Incident,
    LostAndFoundItem,
    Notification,
    Parcel,
    ParcelEvent,
    SeatRemapping,
    TripMerge,
)

router = APIRouter(prefix="/support", tags=["incidents-parcel-complaints-lnf"])


class IncidentCreate(BaseModel):
    trip_id: uuid.UUID
    incident_type: str  # DEFECT | BREAKDOWN | ACCIDENT | DELAY
    severity: str = "MEDIUM"
    description: str
    photo_file_id: uuid.UUID | None = None


class BusSwapRequest(BaseModel):
    trip_id: uuid.UUID
    new_bus_id: uuid.UUID
    reason: str


class TripMergeRequest(BaseModel):
    source_trip_id: uuid.UUID
    target_trip_id: uuid.UUID
    reason: str


class ParcelCreate(BaseModel):
    trip_id: uuid.UUID | None = None
    counter_id: uuid.UUID | None = None
    shift_id: uuid.UUID | None = None
    sender_name: str
    sender_phone: str
    receiver_name: str
    receiver_phone: str
    weight_kg: float
    item_type: str
    charge_poisha: int
    payment_provider: str = "CASH"


class ParcelDeliverRequest(BaseModel):
    otp: str


class ComplaintCreate(BaseModel):
    trip_id: uuid.UUID | None = None
    category: str
    passenger_name: str
    passenger_phone: str
    description: str
    assignee_id: uuid.UUID | None = None


class LostFoundCreate(BaseModel):
    trip_id: uuid.UUID | None = None
    seat_label: str | None = None
    item_description: str
    photo_file_id: uuid.UUID | None = None
    storage_location: str


class LostFoundHandover(BaseModel):
    claimant_name: str
    claimant_phone: str
    claimant_id_no: str


@router.get("/notifications")
async def list_notifications(_: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(Notification).order_by(Notification.created_at.desc()).limit(40))).scalars().all()
    return [
        {
            "id": str(n.id),
            "recipient_phone": n.recipient_phone,
            "channel": n.channel,
            "template": n.template,
            "payload_json": n.payload_json,
            "status": n.status,
            "created_at": n.created_at.isoformat(),
        }
        for n in rows
    ]


@router.get("/incidents")
async def list_incidents(_: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(Incident).order_by(Incident.created_at.desc()).limit(100))).scalars().all()
    return [
        {
            "id": str(i.id),
            "trip_id": str(i.trip_id),
            "incident_type": i.incident_type,
            "severity": i.severity,
            "description": i.description,
            "status": i.status,
            "created_at": i.created_at.isoformat(),
        }
        for i in rows
    ]


@router.post("/incidents", status_code=status.HTTP_201_CREATED)
async def report_incident(
    body: IncidentCreate,
    actor: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    trip = (await db.execute(select(Trip).where(Trip.id == body.trip_id))).scalar_one_or_none()
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")

    inc = Incident(**body.model_dump(), reported_by=actor.id, status="OPEN")
    db.add(inc)
    await db.flush()

    job_card_id = None
    if body.incident_type in {"DEFECT", "BREAKDOWN"} and trip.bus_id:
        jc = WorkshopJobCard(
            bus_id=trip.bus_id,
            incident_id=inc.id,
            title=f"{body.incident_type}: {body.description[:80]}",
            status="OPEN",
        )
        db.add(jc)
        await db.flush()
        job_card_id = str(jc.id)

    await db.commit()
    return {"incident_id": str(inc.id), "job_card_id": job_card_id}


@router.post("/bus-swap")
async def swap_bus(
    body: BusSwapRequest,
    request: Request,
    actor: User = Depends(require_roles("central_dispatcher", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    trip = (await db.execute(select(Trip).where(Trip.id == body.trip_id))).scalar_one_or_none()
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    old_bus_id = trip.bus_id
    trip.bus_id = body.new_bus_id
    db.add(BusSwap(trip_id=trip.id, old_bus_id=old_bus_id, new_bus_id=body.new_bus_id, reason=body.reason, approved_by=actor.id))
    await write_audit_log(
        db,
        actor_id=actor.id,
        action="BUS_SWAPPED",
        entity_type="trip",
        entity_id=str(trip.id),
        reason=body.reason,
        request=request,
    )
    await db.commit()
    return {"trip_id": str(trip.id), "new_bus_id": str(body.new_bus_id)}


@router.post("/trip-merge")
async def merge_trips(
    body: TripMergeRequest,
    request: Request,
    actor: User = Depends(require_roles("ops_manager", "central_dispatcher")),
    db: AsyncSession = Depends(get_db),
):
    src = (await db.execute(select(Trip).where(Trip.id == body.source_trip_id))).scalar_one_or_none()
    tgt = (await db.execute(select(Trip).where(Trip.id == body.target_trip_id))).scalar_one_or_none()
    if not src or not tgt:
        raise HTTPException(status_code=404, detail="Trip not found")

    src.status = "MERGED"
    db.add(TripMerge(source_trip_id=src.id, target_trip_id=tgt.id, reason=body.reason, approved_by=actor.id))

    bookings = (
        await db.execute(select(Booking).where(Booking.trip_id == src.id, Booking.status == "CONFIRMED"))
    ).scalars().all()
    notified = 0
    for b in bookings:
        b.trip_id = tgt.id
        seats = (await db.execute(select(BookingSeat).where(BookingSeat.booking_id == b.id))).scalars().all()
        for s in seats:
            s.trip_id = tgt.id
            db.add(SeatRemapping(booking_id=b.id, old_seat_id=s.seat_id, new_seat_id=s.seat_id, reason=body.reason))
        db.add(
            Notification(
                recipient_phone=b.passenger_phone,
                channel="SMS",
                template="TRIP_MERGED",
                payload_json={"pnr": b.pnr_code, "target_trip_id": str(tgt.id)},
                status="SENT",
                external_ref=f"MOCK-SMS-{b.pnr_code}",
            )
        )
        notified += 1

    await write_audit_log(
        db,
        actor_id=actor.id,
        action="TRIPS_MERGED",
        entity_type="trip",
        entity_id=str(src.id),
        reason=body.reason,
        after_json={"target_trip_id": str(tgt.id), "notified": notified},
        request=request,
    )
    await db.commit()
    return {"merged": True, "passengers_notified": notified}


@router.get("/parcels")
async def list_parcels(_: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(Parcel).order_by(Parcel.created_at.desc()))).scalars().all()
    return [
        {
            "id": str(p.id),
            "tracking_code": p.tracking_code,
            "sender_name": p.sender_name,
            "receiver_name": p.receiver_name,
            "weight_kg": p.weight_kg,
            "item_type": p.item_type,
            "charge_poisha": p.charge_poisha,
            "status": p.status,
        }
        for p in rows
    ]


@router.post("/parcels", status_code=status.HTTP_201_CREATED)
async def create_parcel(
    body: ParcelCreate,
    actor: User = Depends(require_roles("counter_manager", "booking_clerk", "supervisor", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    counter_id = body.counter_id or actor.counter_id
    enforce_counter_scope(actor, counter_id)

    tracking = f"PCL{secrets.token_hex(4).upper()}"
    otp = f"{secrets.randbelow(900000) + 100000}"
    otp_hash = hashlib.sha256(otp.encode()).hexdigest()
    qr_sig = sign_ticket_payload({"tracking": tracking, "charge": body.charge_poisha})

    parcel = Parcel(
        tracking_code=tracking,
        trip_id=body.trip_id,
        counter_id=counter_id,
        shift_id=body.shift_id,
        sender_name=body.sender_name,
        sender_phone=body.sender_phone,
        receiver_name=body.receiver_name,
        receiver_phone=body.receiver_phone,
        weight_kg=body.weight_kg,
        item_type=body.item_type,
        charge_poisha=body.charge_poisha,
        status="BOOKED",
        delivery_otp_hash=otp_hash,
        qr_signature=qr_sig,
        created_by=actor.id,
    )
    db.add(parcel)
    await db.flush()
    db.add(ParcelEvent(parcel_id=parcel.id, status="BOOKED", actor_id=actor.id))
    db.add(
        Payment(
            parcel_id=parcel.id,
            counter_id=counter_id,
            shift_id=body.shift_id,
            provider=body.payment_provider,
            amount_poisha=body.charge_poisha,
            status="SUCCEEDED",
            idempotency_key=f"parcel-{tracking}",
        )
    )
    db.add(
        Notification(
            recipient_phone=body.receiver_phone,
            channel="SMS",
            template="PARCEL_OTP",
            payload_json={"tracking": tracking, "otp": otp},
            status="SENT",
        )
    )
    await db.commit()
    return {
        "id": str(parcel.id),
        "tracking_code": tracking,
        "delivery_otp_preview": otp,
        "qr_signature": qr_sig,
    }


@router.post("/parcels/{parcel_id}/deliver")
async def deliver_parcel(
    parcel_id: uuid.UUID,
    body: ParcelDeliverRequest,
    actor: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    parcel = (await db.execute(select(Parcel).where(Parcel.id == parcel_id))).scalar_one_or_none()
    if not parcel:
        raise HTTPException(status_code=404, detail="Parcel not found")
    otp_hash = hashlib.sha256(body.otp.encode()).hexdigest()
    if otp_hash != parcel.delivery_otp_hash:
        raise HTTPException(status_code=400, detail="Invalid delivery OTP")
    parcel.status = "DELIVERED"
    db.add(ParcelEvent(parcel_id=parcel.id, status="DELIVERED", actor_id=actor.id))
    await db.commit()
    return {"tracking_code": parcel.tracking_code, "status": "DELIVERED"}


@router.get("/complaints")
async def list_complaints(_: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(Complaint).order_by(Complaint.created_at.desc()))).scalars().all()
    return [
        {
            "id": str(c.id),
            "ticket_no": c.ticket_no,
            "category": c.category,
            "passenger_name": c.passenger_name,
            "status": c.status,
            "first_response_due_at": c.first_response_due_at.isoformat(),
            "resolution_due_at": c.resolution_due_at.isoformat(),
        }
        for c in rows
    ]


@router.post("/complaints", status_code=status.HTTP_201_CREATED)
async def create_complaint(
    body: ComplaintCreate,
    _: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    c = Complaint(
        ticket_no=f"CMP{secrets.token_hex(3).upper()}",
        trip_id=body.trip_id,
        category=body.category,
        passenger_name=body.passenger_name,
        passenger_phone=body.passenger_phone,
        description=body.description,
        assignee_id=body.assignee_id,
        status="OPEN",
        first_response_due_at=now + timedelta(hours=24),
        resolution_due_at=now + timedelta(days=7),
    )
    db.add(c)
    await db.commit()
    return {"id": str(c.id), "ticket_no": c.ticket_no, "status": c.status}


@router.post("/complaints/{complaint_id}/escalate")
async def escalate_complaint(
    complaint_id: uuid.UUID,
    _: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    c = (await db.execute(select(Complaint).where(Complaint.id == complaint_id))).scalar_one_or_none()
    if not c:
        raise HTTPException(status_code=404, detail="Complaint not found")
    c.status = "ESCALATED"
    await db.commit()
    return {"id": str(c.id), "status": "ESCALATED"}


@router.get("/lost-and-found")
async def list_lost_and_found(_: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(LostAndFoundItem).order_by(LostAndFoundItem.created_at.desc()))).scalars().all()
    return [
        {
            "id": str(i.id),
            "item_description": i.item_description,
            "storage_location": i.storage_location,
            "seat_label": i.seat_label,
            "status": i.status,
        }
        for i in rows
    ]


@router.post("/lost-and-found", status_code=status.HTTP_201_CREATED)
async def create_lost_found(
    body: LostFoundCreate,
    _: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    item = LostAndFoundItem(**body.model_dump(), status="STORED")
    db.add(item)
    await db.commit()
    return {"id": str(item.id), "status": item.status}


@router.post("/lost-and-found/{item_id}/handover")
async def handover_lost_found(
    item_id: uuid.UUID,
    body: LostFoundHandover,
    actor: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    item = (await db.execute(select(LostAndFoundItem).where(LostAndFoundItem.id == item_id))).scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    item.status = "CLAIMED"
    item.claimant_name = body.claimant_name
    item.claimant_phone = body.claimant_phone
    item.claimant_id_no = body.claimant_id_no
    item.handed_over_by = actor.id
    item.handed_over_at = datetime.now(timezone.utc)
    await db.commit()
    return {"id": str(item.id), "status": "CLAIMED"}
