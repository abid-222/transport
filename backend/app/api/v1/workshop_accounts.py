import uuid
from datetime import date, datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_roles, write_audit_log
from app.core.database import get_db
from app.models.auth import User
from app.models.booking import Booking, Refund, Trip
from app.models.finance import (
    CrewAllowance,
    OwnerSettlement,
    OwnerSettlementAdjustment,
    PartStockMovement,
    PayrollItem,
    PayrollRun,
    TripExpense,
    Tyre,
    WorkshopJobCard,
    WorkshopPart,
)
from app.models.fleet import Bus, BusDocument, CrewMember, Owner
from app.models.ops import Parcel

router = APIRouter(prefix="/accounts", tags=["workshop-compliance-accounts"])


def compute_owner_commission_payable(
    ticket_sales_poisha: int,
    parcel_sales_poisha: int,
    refunds_poisha: int,
    commission_rate_bps: int,
    trip_expenses_poisha: int,
    carry_forward_in_poisha: int = 0,
) -> tuple[int, int]:
    """
    Commission formula:
    owner_payable = (ticket_sales + parcel_sales - refunds) * (1 - commission_rate) - trip_expenses + carry_forward_in
    Do NOT add retained cancellation fees again.
    Returns (commission_poisha, net_payable_poisha).
    """
    gross_net_refunds = ticket_sales_poisha + parcel_sales_poisha - refunds_poisha
    commission_poisha = (gross_net_refunds * commission_rate_bps) // 10000
    owner_share = gross_net_refunds - commission_poisha
    net_payable = owner_share - trip_expenses_poisha + carry_forward_in_poisha
    return commission_poisha, net_payable


class JobCardCreate(BaseModel):
    bus_id: uuid.UUID
    title: str
    odometer_km: int = 0
    notes: str | None = None


class PartCreate(BaseModel):
    sku: str
    name: str
    unit: str = "pcs"
    stock_qty: int = 0
    min_stock_qty: int = 2
    unit_cost_poisha: int = 0


class PartUseRequest(BaseModel):
    part_id: uuid.UUID
    job_card_id: uuid.UUID
    qty_used: int
    reason: str = "Job card consumption"


class TyreCreate(BaseModel):
    serial_no: str
    bus_id: uuid.UUID | None = None
    position: str | None = None
    brand: str
    purchase_cost_poisha: int
    installed_km: int = 0


class TripExpenseCreate(BaseModel):
    trip_id: uuid.UUID
    category: str  # FUEL | TOLL | FOOD | REPAIR | OTHER
    amount_poisha: int
    litres: float | None = None
    odometer_km: int | None = None
    receipt_file_id: uuid.UUID | None = None


class OwnerSettlementCreate(BaseModel):
    owner_id: uuid.UUID
    period_start: date
    period_end: date


class PostCloseAdjustmentRequest(BaseModel):
    refund_id: uuid.UUID | None = None
    amount_poisha: int
    reason: str


@router.get("/workshop/job-cards")
async def list_job_cards(_: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(WorkshopJobCard).order_by(WorkshopJobCard.created_at.desc()))).scalars().all()
    return [
        {
            "id": str(j.id),
            "bus_id": str(j.bus_id),
            "title": j.title,
            "status": j.status,
            "odometer_km": j.odometer_km,
        }
        for j in rows
    ]


@router.post("/workshop/job-cards", status_code=status.HTTP_201_CREATED)
async def create_job_card(
    body: JobCardCreate,
    _: User = Depends(require_roles("workshop_engineer", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    jc = WorkshopJobCard(**body.model_dump(), status="OPEN")
    db.add(jc)
    await db.commit()
    return {"id": str(jc.id), "status": jc.status}


@router.get("/workshop/parts")
async def list_parts(_: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(WorkshopPart).order_by(WorkshopPart.name))).scalars().all()
    return [
        {
            "id": str(p.id),
            "sku": p.sku,
            "name": p.name,
            "unit": p.unit,
            "stock_qty": p.stock_qty,
            "min_stock_qty": p.min_stock_qty,
            "unit_cost_poisha": p.unit_cost_poisha,
        }
        for p in rows
    ]


@router.post("/workshop/parts", status_code=status.HTTP_201_CREATED)
async def create_part(
    body: PartCreate,
    _: User = Depends(require_roles("workshop_engineer", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    p = WorkshopPart(**body.model_dump())
    db.add(p)
    await db.commit()
    return {"id": str(p.id), "sku": p.sku, "stock_qty": p.stock_qty}


@router.post("/workshop/parts/consume")
async def consume_part(
    body: PartUseRequest,
    actor: User = Depends(require_roles("workshop_engineer", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    part = (await db.execute(select(WorkshopPart).where(WorkshopPart.id == body.part_id))).scalar_one_or_none()
    if not part:
        raise HTTPException(status_code=404, detail="Part not found")
    if part.stock_qty < body.qty_used:
        raise HTTPException(status_code=400, detail="Insufficient part stock")
    part.stock_qty -= body.qty_used
    db.add(
        PartStockMovement(
            part_id=part.id,
            job_card_id=body.job_card_id,
            qty_delta=-body.qty_used,
            reason=body.reason,
            actor_id=actor.id,
        )
    )
    await db.commit()
    return {"part_id": str(part.id), "remaining_stock": part.stock_qty, "low_stock": part.stock_qty <= part.min_stock_qty}


@router.get("/workshop/tyres")
async def list_tyres(_: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(Tyre).order_by(Tyre.serial_no))).scalars().all()
    return [
        {
            "id": str(t.id),
            "serial_no": t.serial_no,
            "brand": t.brand,
            "bus_id": str(t.bus_id) if t.bus_id else None,
            "position": t.position,
            "purchase_cost_poisha": t.purchase_cost_poisha,
            "installed_km": t.installed_km,
            "removed_km": t.removed_km,
            "status": t.status,
        }
        for t in rows
    ]


@router.post("/workshop/tyres", status_code=status.HTTP_201_CREATED)
async def create_tyre(
    body: TyreCreate,
    _: User = Depends(require_roles("workshop_engineer", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    tyre = Tyre(**body.model_dump(), status="MOUNTED" if body.bus_id else "IN_STOCK")
    db.add(tyre)
    await db.commit()
    return {"id": str(tyre.id), "serial_no": tyre.serial_no}


@router.get("/workshop/tyres/{tyre_id}/cost-per-km")
async def tyre_cost_per_km(
    tyre_id: uuid.UUID,
    current_km: int | None = None,
    _: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    tyre = (await db.execute(select(Tyre).where(Tyre.id == tyre_id))).scalar_one_or_none()
    if not tyre:
        raise HTTPException(status_code=404, detail="Tyre not found")
    end_km = tyre.removed_km or current_km or tyre.installed_km
    km_run = max(1, end_km - tyre.installed_km)
    return {
        "serial_no": tyre.serial_no,
        "km_run": km_run,
        "cost_per_km_poisha": tyre.purchase_cost_poisha // km_run,
    }


@router.get("/compliance/alerts")
async def compliance_alerts(
    _: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    today = datetime.now(timezone.utc).date()
    alerts: list[dict] = []

    docs = (await db.execute(select(BusDocument))).scalars().all()
    for d in docs:
        days_left = (d.valid_to - today).days
        if days_left <= 30:
            tier = "EXPIRED" if days_left < 0 else ("7_DAYS" if days_left <= 7 else ("15_DAYS" if days_left <= 15 else "30_DAYS"))
            alerts.append({"kind": "BUS_DOCUMENT", "doc_type": d.doc_type, "entity_id": str(d.bus_id), "days_left": days_left, "tier": tier})

    crew = (await db.execute(select(CrewMember).where(CrewMember.licence_valid_to.is_not(None)))).scalars().all()
    for c in crew:
        if not c.licence_valid_to:
            continue
        days_left = (c.licence_valid_to - today).days
        if days_left <= 30:
            tier = "EXPIRED" if days_left < 0 else ("7_DAYS" if days_left <= 7 else ("15_DAYS" if days_left <= 15 else "30_DAYS"))
            alerts.append({"kind": "DRIVER_LICENCE", "name": c.full_name, "entity_id": str(c.id), "days_left": days_left, "tier": tier})

    buses = (await db.execute(select(Bus))).scalars().all()
    for b in buses:
        if b.odometer_km >= b.next_service_km - 500:
            alerts.append({"kind": "SERVICE_DUE", "registration_no": b.registration_no, "entity_id": str(b.id), "km_to_service": b.next_service_km - b.odometer_km})

    return alerts


@router.get("/expenses")
async def list_expenses(_: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(TripExpense).order_by(TripExpense.created_at.desc()).limit(100))).scalars().all()
    return [
        {
            "id": str(e.id),
            "trip_id": str(e.trip_id),
            "category": e.category,
            "amount_poisha": e.amount_poisha,
            "litres": e.litres,
            "odometer_km": e.odometer_km,
            "status": e.status,
            "created_at": e.created_at.isoformat(),
        }
        for e in rows
    ]


@router.post("/expenses", status_code=status.HTTP_201_CREATED)
async def submit_trip_expense(
    body: TripExpenseCreate,
    actor: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    exp = TripExpense(**body.model_dump(), submitted_by=actor.id, status="PENDING")
    db.add(exp)
    await db.commit()
    fuel_alert = False
    if body.category == "FUEL" and body.litres and body.litres > 0 and body.odometer_km:
        # Simple check: if > 100L for a single leg, flag for review
        fuel_alert = body.litres > 120
    return {"id": str(exp.id), "status": exp.status, "fuel_alert": fuel_alert}


@router.post("/expenses/{expense_id}/approve")
async def approve_trip_expense(
    expense_id: uuid.UUID,
    actor: User = Depends(require_roles("accounts", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    exp = (await db.execute(select(TripExpense).where(TripExpense.id == expense_id))).scalar_one_or_none()
    if not exp:
        raise HTTPException(status_code=404, detail="Expense not found")
    exp.status = "APPROVED"
    exp.approved_by = actor.id
    await db.commit()
    return {"id": str(exp.id), "status": "APPROVED"}


@router.get("/payroll")
async def list_payroll_runs(
    _: User = Depends(require_roles("accounts", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    runs = (await db.execute(select(PayrollRun).order_by(PayrollRun.period_month.desc()))).scalars().all()
    out = []
    for r in runs:
        items = (await db.execute(select(PayrollItem).where(PayrollItem.payroll_run_id == r.id))).scalars().all()
        out.append(
            {
                "id": str(r.id),
                "period_month": r.period_month,
                "status": r.status,
                "staff_count": len(items),
                "total_net_poisha": sum(i.net_poisha for i in items),
                "created_at": r.created_at.isoformat(),
            }
        )
    return out


@router.post("/payroll/{period_month}")
async def run_payroll(
    period_month: str,
    actor: User = Depends(require_roles("accounts", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    crew_list = (await db.execute(select(CrewMember).where(CrewMember.is_active.is_(True)))).scalars().all()
    run = PayrollRun(period_month=period_month, status="DRAFT", created_by=actor.id)
    db.add(run)
    await db.flush()
    total_poisha = 0
    for c in crew_list:
        allowances = sum(
            a.amount_poisha
            for a in (await db.execute(select(CrewAllowance).where(CrewAllowance.crew_id == c.id, CrewAllowance.status == "APPROVED"))).scalars().all()
        )
        net = c.base_salary_poisha + allowances
        total_poisha += net
        db.add(
            PayrollItem(
                payroll_run_id=run.id,
                crew_id=c.id,
                base_salary_poisha=c.base_salary_poisha,
                allowance_poisha=allowances,
                deduction_poisha=0,
                net_poisha=net,
            )
        )
    await db.commit()
    return {"payroll_run_id": str(run.id), "period_month": period_month, "total_net_poisha": total_poisha}


@router.get("/owner-settlements")
async def list_owner_settlements(_: User = Depends(require_roles("accounts", "ops_manager")), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(OwnerSettlement).order_by(OwnerSettlement.created_at.desc()))).scalars().all()
    return [
        {
            "id": str(s.id),
            "owner_id": str(s.owner_id),
            "period_start": s.period_start.isoformat(),
            "period_end": s.period_end.isoformat(),
            "ticket_sales_poisha": s.ticket_sales_poisha,
            "parcel_sales_poisha": s.parcel_sales_poisha,
            "refunds_poisha": s.refunds_poisha,
            "commission_poisha": s.commission_poisha,
            "trip_expenses_poisha": s.trip_expenses_poisha,
            "carry_forward_in_poisha": s.carry_forward_in_poisha,
            "net_payable_poisha": s.net_payable_poisha,
            "status": s.status,
        }
        for s in rows
    ]


@router.post("/owner-settlements", status_code=status.HTTP_201_CREATED)
async def generate_owner_settlement(
    body: OwnerSettlementCreate,
    _: User = Depends(require_roles("accounts", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    owner = (await db.execute(select(Owner).where(Owner.id == body.owner_id))).scalar_one_or_none()
    if not owner:
        raise HTTPException(status_code=404, detail="Owner not found")

    buses = (await db.execute(select(Bus).where(Bus.owner_id == owner.id))).scalars().all()
    bus_ids = [b.id for b in buses]
    trips = []
    if bus_ids:
        trips = (
            await db.execute(
                select(Trip).where(
                    Trip.bus_id.in_(bus_ids),
                    Trip.service_date >= body.period_start,
                    Trip.service_date <= body.period_end,
                )
            )
        ).scalars().all()
    trip_ids = [t.id for t in trips]

    ticket_sales = 0
    parcel_sales = 0
    refunds_total = 0
    expenses_total = 0

    if trip_ids:
        bookings = (await db.execute(select(Booking).where(Booking.trip_id.in_(trip_ids), Booking.status.in_(["CONFIRMED", "REFUNDED"])))).scalars().all()
        ticket_sales = sum(b.total_poisha for b in bookings)
        booking_ids = [b.id for b in bookings]
        if booking_ids:
            refunds_total = sum(r.amount_poisha for r in (await db.execute(select(Refund).where(Refund.booking_id.in_(booking_ids)))).scalars().all())
        parcel_sales = sum(p.charge_poisha for p in (await db.execute(select(Parcel).where(Parcel.trip_id.in_(trip_ids)))).scalars().all())
        expenses_total = sum(e.amount_poisha for e in (await db.execute(select(TripExpense).where(TripExpense.trip_id.in_(trip_ids), TripExpense.status == "APPROVED"))).scalars().all())

    prev = (
        await db.execute(
            select(OwnerSettlement)
            .where(OwnerSettlement.owner_id == owner.id, OwnerSettlement.status == "CLOSED")
            .order_by(OwnerSettlement.period_end.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    carry_in = prev.net_payable_poisha if (prev and prev.net_payable_poisha < 0) else 0

    if owner.settlement_model == "FIXED_RENT":
        commission = 0
        net_payable = owner.fixed_rent_poisha + carry_in
    else:
        commission, net_payable = compute_owner_commission_payable(
            ticket_sales,
            parcel_sales,
            refunds_total,
            owner.commission_rate_bps,
            expenses_total,
            carry_in,
        )

    stmt = OwnerSettlement(
        owner_id=owner.id,
        period_start=body.period_start,
        period_end=body.period_end,
        ticket_sales_poisha=ticket_sales,
        parcel_sales_poisha=parcel_sales,
        refunds_poisha=refunds_total,
        commission_poisha=commission,
        trip_expenses_poisha=expenses_total,
        carry_forward_in_poisha=carry_in,
        net_payable_poisha=net_payable,
        status="DRAFT",
    )
    db.add(stmt)
    await db.commit()
    return {"id": str(stmt.id), "net_payable_poisha": net_payable, "status": "DRAFT"}


@router.post("/owner-settlements/{settlement_id}/close")
async def close_owner_settlement(
    settlement_id: uuid.UUID,
    request: Request,
    actor: User = Depends(require_roles("accounts", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    stmt = (await db.execute(select(OwnerSettlement).where(OwnerSettlement.id == settlement_id))).scalar_one_or_none()
    if not stmt:
        raise HTTPException(status_code=404, detail="Settlement not found")
    if stmt.status == "CLOSED":
        raise HTTPException(status_code=400, detail="Closed statement is immutable")
    stmt.status = "CLOSED"
    stmt.closed_at = datetime.now(timezone.utc)
    stmt.closed_by = actor.id
    await write_audit_log(
        db,
        actor_id=actor.id,
        action="OWNER_SETTLEMENT_CLOSED",
        entity_type="owner_settlement",
        entity_id=str(stmt.id),
        after_json={"net_payable_poisha": stmt.net_payable_poisha},
        request=request,
    )
    await db.commit()
    return {"id": str(stmt.id), "status": "CLOSED"}


@router.post("/owner-settlements/{settlement_id}/adjustments", status_code=status.HTTP_201_CREATED)
async def add_post_close_adjustment(
    settlement_id: uuid.UUID,
    body: PostCloseAdjustmentRequest,
    _: User = Depends(require_roles("accounts", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    """Add adjustment to a DRAFT next-cycle statement for refunds after a prior statement closed."""
    stmt = (await db.execute(select(OwnerSettlement).where(OwnerSettlement.id == settlement_id))).scalar_one_or_none()
    if not stmt:
        raise HTTPException(status_code=404, detail="Settlement not found")
    if stmt.status == "CLOSED":
        raise HTTPException(status_code=400, detail="Cannot edit a CLOSED statement; apply adjustment to next DRAFT statement")
    adj = OwnerSettlementAdjustment(settlement_id=stmt.id, **body.model_dump())
    stmt.net_payable_poisha += body.amount_poisha
    db.add(adj)
    await db.commit()
    return {"id": str(adj.id), "new_net_payable_poisha": stmt.net_payable_poisha}
