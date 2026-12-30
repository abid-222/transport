import uuid
from datetime import date, datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_roles, write_audit_log
from app.core.database import get_db
from app.models.auth import User
from app.models.fleet import Bus, BusDocument, BusSeat, BusType, CrewLeave, CrewMember, Owner

router = APIRouter(prefix="/fleet", tags=["fleet"])


class BusTypeCreate(BaseModel):
    code: str
    name: str
    bus_class: str  # NON_AC | AC | SLEEPER
    layout_type: str  # 2x2 | 2x1 | SLEEPER
    total_seats: int
    has_upper_deck: bool = False
    layout_json: dict


class OwnerCreate(BaseModel):
    name: str
    phone: str
    settlement_model: str = "COMMISSION"
    commission_rate_bps: int = 1500
    fixed_rent_poisha: int = 0
    is_company_owned: bool = False


class BusCreate(BaseModel):
    registration_no: str
    bus_type_id: uuid.UUID
    owner_id: uuid.UUID
    odometer_km: int = 0
    status: str = "FIT"
    is_attached: bool = False
    next_service_km: int = 10000


class BusStatusUpdate(BaseModel):
    status: str  # FIT | HOLD | BREAKDOWN
    odometer_km: int | None = None


class BusDocumentCreate(BaseModel):
    bus_id: uuid.UUID
    doc_type: str  # FITNESS | ROUTE_PERMIT | TAX_TOKEN | INSURANCE
    doc_number: str
    valid_from: date
    valid_to: date
    file_id: uuid.UUID | None = None


class CrewCreate(BaseModel):
    full_name: str
    phone: str
    crew_role: str  # DRIVER | SUPERVISOR | HELPER
    licence_no: str | None = None
    licence_valid_to: date | None = None
    base_salary_poisha: int = 0


class CrewLeaveCreate(BaseModel):
    crew_id: uuid.UUID
    leave_from: date
    leave_to: date
    reason: str


@router.get("/bus-types")
async def list_bus_types(_: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(BusType).order_by(BusType.code))).scalars().all()
    return [
        {
            "id": str(bt.id),
            "code": bt.code,
            "name": bt.name,
            "bus_class": bt.bus_class,
            "layout_type": bt.layout_type,
            "total_seats": bt.total_seats,
            "has_upper_deck": bt.has_upper_deck,
            "layout_json": bt.layout_json,
        }
        for bt in rows
    ]


@router.post("/bus-types", status_code=status.HTTP_201_CREATED)
async def create_bus_type(
    body: BusTypeCreate,
    _: User = Depends(require_roles("ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    bt = BusType(**body.model_dump())
    db.add(bt)
    await db.flush()

    seats_spec = body.layout_json.get("seats", [])
    if seats_spec:
        for s in seats_spec:
            db.add(
                BusSeat(
                    bus_type_id=bt.id,
                    seat_label=s["label"],
                    deck=s.get("deck", "LOWER"),
                    row_no=s["row"],
                    col_no=s["col"],
                    seat_type=s.get("seat_type", "SLEEPER" if body.bus_class == "SLEEPER" else "REGULAR"),
                )
            )
    else:
        cols = 4 if body.layout_type == "2x2" else 3
        rows_count = max(1, (body.total_seats + cols - 1) // cols)
        idx = 0
        for r in range(1, rows_count + 1):
            for c in range(1, cols + 1):
                if idx >= body.total_seats:
                    break
                label = f"{chr(64 + r)}{c}"
                db.add(
                    BusSeat(
                        bus_type_id=bt.id,
                        seat_label=label,
                        deck="LOWER",
                        row_no=r,
                        col_no=c,
                        seat_type="REGULAR",
                    )
                )
                idx += 1

    await db.commit()
    return {"id": str(bt.id), "code": bt.code, "total_seats": bt.total_seats}


@router.delete("/bus-types/{bus_type_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_bus_type(
    bus_type_id: uuid.UUID,
    _: User = Depends(require_roles("ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    bt = (await db.execute(select(BusType).where(BusType.id == bus_type_id))).scalar_one_or_none()
    if not bt:
        raise HTTPException(status_code=404, detail="Bus type not found")
    await db.delete(bt)
    await db.commit()


@router.get("/owners")
async def list_owners(_: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(Owner).order_by(Owner.name))).scalars().all()
    return [
        {
            "id": str(o.id),
            "name": o.name,
            "phone": o.phone,
            "settlement_model": o.settlement_model,
            "commission_rate_bps": o.commission_rate_bps,
            "fixed_rent_poisha": o.fixed_rent_poisha,
            "is_company_owned": o.is_company_owned,
        }
        for o in rows
    ]


@router.post("/owners", status_code=status.HTTP_201_CREATED)
async def create_owner(
    body: OwnerCreate,
    _: User = Depends(require_roles("ops_manager", "accounts")),
    db: AsyncSession = Depends(get_db),
):
    owner = Owner(**body.model_dump())
    db.add(owner)
    await db.commit()
    return {"id": str(owner.id), "name": owner.name}


@router.get("/buses")
async def list_buses(_: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    buses = (await db.execute(select(Bus).order_by(Bus.registration_no))).scalars().all()
    return [
        {
            "id": str(b.id),
            "registration_no": b.registration_no,
            "bus_type_id": str(b.bus_type_id),
            "owner_id": str(b.owner_id),
            "odometer_km": b.odometer_km,
            "status": b.status,
            "is_attached": b.is_attached,
            "next_service_km": b.next_service_km,
        }
        for b in buses
    ]


@router.post("/buses", status_code=status.HTTP_201_CREATED)
async def create_bus(
    body: BusCreate,
    _: User = Depends(require_roles("ops_manager", "workshop_engineer")),
    db: AsyncSession = Depends(get_db),
):
    bus = Bus(**body.model_dump())
    db.add(bus)
    await db.commit()
    return {"id": str(bus.id), "registration_no": bus.registration_no}


@router.patch("/buses/{bus_id}/status")
async def update_bus_status(
    bus_id: uuid.UUID,
    body: BusStatusUpdate,
    request: Request,
    actor: User = Depends(require_roles("workshop_engineer", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    bus = (await db.execute(select(Bus).where(Bus.id == bus_id))).scalar_one_or_none()
    if not bus:
        raise HTTPException(status_code=404, detail="Bus not found")
    before = {"status": bus.status, "odometer_km": bus.odometer_km}
    bus.status = body.status
    if body.odometer_km is not None:
        bus.odometer_km = body.odometer_km
    await write_audit_log(
        db,
        actor_id=actor.id,
        action="BUS_STATUS_UPDATED",
        entity_type="bus",
        entity_id=str(bus.id),
        before_json=before,
        after_json={"status": bus.status, "odometer_km": bus.odometer_km},
        request=request,
    )
    await db.commit()
    return {"id": str(bus.id), "status": bus.status}


@router.delete("/buses/{bus_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_bus(
    bus_id: uuid.UUID,
    _: User = Depends(require_roles("ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    b = (await db.execute(select(Bus).where(Bus.id == bus_id))).scalar_one_or_none()
    if not b:
        raise HTTPException(status_code=404, detail="Bus not found")
    await db.delete(b)
    await db.commit()


@router.get("/bus-documents")
async def list_bus_documents(_: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(BusDocument).order_by(BusDocument.valid_to))).scalars().all()
    return [
        {
            "id": str(d.id),
            "bus_id": str(d.bus_id),
            "doc_type": d.doc_type,
            "doc_number": d.doc_number,
            "valid_from": d.valid_from.isoformat(),
            "valid_to": d.valid_to.isoformat(),
        }
        for d in rows
    ]


@router.post("/bus-documents", status_code=status.HTTP_201_CREATED)
async def add_bus_document(
    body: BusDocumentCreate,
    _: User = Depends(require_roles("ops_manager", "workshop_engineer")),
    db: AsyncSession = Depends(get_db),
):
    doc = BusDocument(**body.model_dump())
    db.add(doc)
    await db.commit()
    return {"id": str(doc.id), "doc_type": doc.doc_type, "valid_to": doc.valid_to.isoformat()}


@router.get("/crew")
async def list_crew(_: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(CrewMember).order_by(CrewMember.full_name))).scalars().all()
    return [
        {
            "id": str(c.id),
            "full_name": c.full_name,
            "phone": c.phone,
            "crew_role": c.crew_role,
            "licence_no": c.licence_no,
            "licence_valid_to": c.licence_valid_to.isoformat() if c.licence_valid_to else None,
            "rest_until": c.rest_until.isoformat() if c.rest_until else None,
            "is_active": c.is_active,
        }
        for c in rows
    ]


@router.post("/crew", status_code=status.HTTP_201_CREATED)
async def create_crew_member(
    body: CrewCreate,
    _: User = Depends(require_roles("crew_roster", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    cm = CrewMember(**body.model_dump())
    db.add(cm)
    await db.commit()
    return {"id": str(cm.id), "full_name": cm.full_name}


@router.delete("/crew/{crew_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_crew_member(
    crew_id: uuid.UUID,
    _: User = Depends(require_roles("crew_roster", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    cm = (await db.execute(select(CrewMember).where(CrewMember.id == crew_id))).scalar_one_or_none()
    if not cm:
        raise HTTPException(status_code=404, detail="Crew member not found")
    await db.delete(cm)
    await db.commit()


@router.get("/crew-leaves")
async def list_crew_leaves(_: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(CrewLeave).order_by(CrewLeave.leave_from.desc()))).scalars().all()
    return [
        {
            "id": str(l.id),
            "crew_id": str(l.crew_id),
            "leave_from": l.leave_from.isoformat(),
            "leave_to": l.leave_to.isoformat(),
            "reason": l.reason,
        }
        for l in rows
    ]


@router.post("/crew-leaves", status_code=status.HTTP_201_CREATED)
async def create_crew_leave(
    body: CrewLeaveCreate,
    actor: User = Depends(require_roles("crew_roster", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    leave = CrewLeave(**body.model_dump(), approved_by=actor.id)
    db.add(leave)
    await db.commit()
    return {"id": str(leave.id), "status": "approved"}
