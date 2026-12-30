import uuid
from datetime import date
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_roles, write_audit_log
from app.core.database import get_db
from app.models.auth import User
from app.models.master import (
    Counter,
    CounterArea,
    DiscountPolicy,
    FareChart,
    FareRule,
    Route,
    RoutePermit,
    RouteStop,
    Terminal,
)

router = APIRouter(prefix="/master", tags=["master"])


class TerminalCreate(BaseModel):
    code: str
    name: str
    city: str
    address: str | None = None
    latitude: float | None = None
    longitude: float | None = None


class CounterAreaCreate(BaseModel):
    terminal_id: uuid.UUID
    name: str


class CounterCreate(BaseModel):
    counter_area_id: uuid.UUID
    code: str
    name: str


class RouteStopIn(BaseModel):
    terminal_id: uuid.UUID
    sequence_no: int
    stop_type: str = "BOTH"  # BOARDING | INTERMEDIATE | BOTH
    offset_minutes: int = 0
    distance_from_origin_km: float = 0.0


class RouteCreate(BaseModel):
    code: str
    name: str
    origin_terminal_id: uuid.UUID
    destination_terminal_id: uuid.UUID
    distance_km: float
    estimated_duration_min: int
    is_long_trip: bool = False
    stops: list[RouteStopIn]


class RoutePermitCreate(BaseModel):
    route_id: uuid.UUID
    permit_number: str
    issuing_authority: str = "BRTA"
    valid_from: date
    valid_to: date
    document_file_id: uuid.UUID | None = None


class FareChartCreate(BaseModel):
    name: str
    effective_from: date
    effective_to: date
    priority: int = 1
    is_eid_special: bool = False
    max_non_ac_rate_per_km_poisha: int = 220


class FareRuleCreate(BaseModel):
    fare_chart_id: uuid.UUID
    route_id: uuid.UUID
    from_stop_seq: int
    to_stop_seq: int
    bus_class: str  # NON_AC | AC | SLEEPER
    fare_poisha: int


class DiscountPolicyUpsert(BaseModel):
    role_code: str
    max_percent: int
    max_amount_poisha: int
    requires_approval: bool = True


@router.get("/terminals")
async def list_terminals(_: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(Terminal).order_by(Terminal.name))).scalars().all()
    return [
        {
            "id": str(t.id),
            "code": t.code,
            "name": t.name,
            "city": t.city,
            "address": t.address,
            "latitude": t.latitude,
            "longitude": t.longitude,
            "is_active": t.is_active,
        }
        for t in rows
    ]


@router.post("/terminals", status_code=status.HTTP_201_CREATED)
async def create_terminal(
    body: TerminalCreate,
    _: User = Depends(require_roles("ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    t = Terminal(**body.model_dump())
    db.add(t)
    await db.commit()
    await db.refresh(t)
    return {"id": str(t.id), "code": t.code, "name": t.name, "city": t.city}


@router.put("/terminals/{terminal_id}")
async def update_terminal(
    terminal_id: uuid.UUID,
    body: TerminalCreate,
    _: User = Depends(require_roles("ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    t = (await db.execute(select(Terminal).where(Terminal.id == terminal_id))).scalar_one_or_none()
    if not t:
        raise HTTPException(status_code=404, detail="Terminal not found")
    for k, v in body.model_dump().items():
        setattr(t, k, v)
    await db.commit()
    return {"id": str(t.id), "code": t.code, "name": t.name, "city": t.city}


@router.delete("/terminals/{terminal_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_terminal(
    terminal_id: uuid.UUID,
    _: User = Depends(require_roles("ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    t = (await db.execute(select(Terminal).where(Terminal.id == terminal_id))).scalar_one_or_none()
    if not t:
        raise HTTPException(status_code=404, detail="Terminal not found")
    await db.delete(t)
    await db.commit()


@router.get("/counter-areas")
async def list_counter_areas(_: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(CounterArea).order_by(CounterArea.name))).scalars().all()
    return [{"id": str(a.id), "terminal_id": str(a.terminal_id), "name": a.name} for a in rows]


@router.get("/counters")
async def list_counters(_: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(Counter).order_by(Counter.code))).scalars().all()
    return [
        {"id": str(c.id), "counter_area_id": str(c.counter_area_id), "code": c.code, "name": c.name, "is_active": c.is_active}
        for c in rows
    ]


@router.post("/counter-areas", status_code=status.HTTP_201_CREATED)
async def create_counter_area(
    body: CounterAreaCreate,
    _: User = Depends(require_roles("ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    area = CounterArea(**body.model_dump())
    db.add(area)
    await db.commit()
    await db.refresh(area)
    return {"id": str(area.id), "name": area.name}


@router.post("/counters", status_code=status.HTTP_201_CREATED)
async def create_counter(
    body: CounterCreate,
    _: User = Depends(require_roles("ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    c = Counter(**body.model_dump())
    db.add(c)
    await db.commit()
    await db.refresh(c)
    return {"id": str(c.id), "code": c.code, "name": c.name}


@router.get("/routes")
async def list_routes(_: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    routes = (await db.execute(select(Route).order_by(Route.code))).scalars().all()
    out = []
    for r in routes:
        stops = (
            await db.execute(select(RouteStop).where(RouteStop.route_id == r.id).order_by(RouteStop.sequence_no))
        ).scalars().all()
        out.append(
            {
                "id": str(r.id),
                "code": r.code,
                "name": r.name,
                "origin_terminal_id": str(r.origin_terminal_id),
                "destination_terminal_id": str(r.destination_terminal_id),
                "distance_km": r.distance_km,
                "estimated_duration_min": r.estimated_duration_min,
                "is_long_trip": r.is_long_trip,
                "stops": [
                    {
                        "id": str(s.id),
                        "terminal_id": str(s.terminal_id),
                        "sequence_no": s.sequence_no,
                        "stop_type": s.stop_type,
                        "offset_minutes": s.offset_minutes,
                        "distance_from_origin_km": s.distance_from_origin_km,
                    }
                    for s in stops
                ],
            }
        )
    return out


@router.post("/routes", status_code=status.HTTP_201_CREATED)
async def create_route(
    body: RouteCreate,
    _: User = Depends(require_roles("ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    if len(body.stops) < 2:
        raise HTTPException(status_code=400, detail="Route must have at least 2 stops")
    is_long = body.is_long_trip or body.distance_km >= 250 or body.estimated_duration_min >= 360
    route = Route(
        code=body.code,
        name=body.name,
        origin_terminal_id=body.origin_terminal_id,
        destination_terminal_id=body.destination_terminal_id,
        distance_km=body.distance_km,
        estimated_duration_min=body.estimated_duration_min,
        is_long_trip=is_long,
    )
    db.add(route)
    await db.flush()
    for st in body.stops:
        db.add(RouteStop(route_id=route.id, **st.model_dump()))
    await db.commit()
    return {"id": str(route.id), "code": route.code, "is_long_trip": is_long}


@router.delete("/routes/{route_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_route(
    route_id: uuid.UUID,
    _: User = Depends(require_roles("ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    r = (await db.execute(select(Route).where(Route.id == route_id))).scalar_one_or_none()
    if not r:
        raise HTTPException(status_code=404, detail="Route not found")
    await db.delete(r)
    await db.commit()


@router.get("/permits")
async def list_route_permits(_: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(RoutePermit).order_by(RoutePermit.valid_to))).scalars().all()
    return [
        {
            "id": str(p.id),
            "route_id": str(p.route_id),
            "permit_number": p.permit_number,
            "issuing_authority": p.issuing_authority,
            "valid_from": p.valid_from.isoformat(),
            "valid_to": p.valid_to.isoformat(),
        }
        for p in rows
    ]


@router.post("/permits", status_code=status.HTTP_201_CREATED)
async def create_route_permit(
    body: RoutePermitCreate,
    _: User = Depends(require_roles("ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    p = RoutePermit(**body.model_dump())
    db.add(p)
    await db.commit()
    return {"id": str(p.id), "permit_number": p.permit_number}


@router.get("/fare-charts")
async def list_fare_charts(_: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    charts = (await db.execute(select(FareChart).order_by(FareChart.priority.desc()))).scalars().all()
    return [
        {
            "id": str(c.id),
            "name": c.name,
            "effective_from": c.effective_from.isoformat(),
            "effective_to": c.effective_to.isoformat(),
            "priority": c.priority,
            "is_eid_special": c.is_eid_special,
            "max_non_ac_rate_per_km_poisha": c.max_non_ac_rate_per_km_poisha,
            "is_active": c.is_active,
        }
        for c in charts
    ]


@router.post("/fare-charts", status_code=status.HTTP_201_CREATED)
async def create_fare_chart(
    body: FareChartCreate,
    request: Request,
    actor: User = Depends(require_roles("ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    chart = FareChart(**body.model_dump())
    db.add(chart)
    await db.flush()
    await write_audit_log(
        db,
        actor_id=actor.id,
        action="FARE_CHART_CREATED",
        entity_type="fare_chart",
        entity_id=str(chart.id),
        after_json={"name": chart.name, "is_eid_special": chart.is_eid_special},
        request=request,
    )
    await db.commit()
    return {"id": str(chart.id), "name": chart.name}


@router.delete("/fare-charts/{chart_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_fare_chart(
    chart_id: uuid.UUID,
    _: User = Depends(require_roles("ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    c = (await db.execute(select(FareChart).where(FareChart.id == chart_id))).scalar_one_or_none()
    if not c:
        raise HTTPException(status_code=404, detail="Fare chart not found")
    await db.delete(c)
    await db.commit()


@router.get("/fare-rules")
async def list_fare_rules(_: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(FareRule))).scalars().all()
    return [
        {
            "id": str(r.id),
            "fare_chart_id": str(r.fare_chart_id),
            "route_id": str(r.route_id),
            "from_stop_seq": r.from_stop_seq,
            "to_stop_seq": r.to_stop_seq,
            "bus_class": r.bus_class,
            "fare_poisha": r.fare_poisha,
        }
        for r in rows
    ]


@router.post("/fare-rules", status_code=status.HTTP_201_CREATED)
async def create_fare_rule(
    body: FareRuleCreate,
    _: User = Depends(require_roles("ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    if body.from_stop_seq >= body.to_stop_seq:
        raise HTTPException(status_code=400, detail="from_stop_seq must be less than to_stop_seq")

    chart = (await db.execute(select(FareChart).where(FareChart.id == body.fare_chart_id))).scalar_one_or_none()
    if not chart:
        raise HTTPException(status_code=404, detail="Fare chart not found")

    if body.bus_class == "NON_AC":
        stops = (
            await db.execute(
                select(RouteStop).where(
                    RouteStop.route_id == body.route_id,
                    RouteStop.sequence_no.in_([body.from_stop_seq, body.to_stop_seq]),
                )
            )
        ).scalars().all()
        if len(stops) != 2:
            raise HTTPException(status_code=400, detail="Invalid stop sequence for route")
        stop_map = {s.sequence_no: s.distance_from_origin_km for s in stops}
        seg_km = max(1.0, stop_map[body.to_stop_seq] - stop_map[body.from_stop_seq])
        max_allowed = int(seg_km * chart.max_non_ac_rate_per_km_poisha)
        if body.fare_poisha > max_allowed:
            raise HTTPException(
                status_code=400,
                detail=f"Non-AC fare {body.fare_poisha} exceeds BRTA cap {max_allowed} poisha for {seg_km} km",
            )

    rule = FareRule(**body.model_dump())
    db.add(rule)
    await db.commit()
    return {"id": str(rule.id), "fare_poisha": rule.fare_poisha}


@router.get("/fares/lookup")
async def lookup_fare(
    route_id: uuid.UUID,
    from_stop_seq: int,
    to_stop_seq: int,
    bus_class: str,
    travel_date: date,
    _: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Resolve active fare rule by highest priority (e.g., Eid chart) for the travel date."""
    stmt = (
        select(FareRule, FareChart)
        .join(FareChart, FareRule.fare_chart_id == FareChart.id)
        .where(
            FareChart.is_active.is_(True),
            FareChart.effective_from <= travel_date,
            FareChart.effective_to >= travel_date,
            FareRule.route_id == route_id,
            FareRule.from_stop_seq == from_stop_seq,
            FareRule.to_stop_seq == to_stop_seq,
            FareRule.bus_class == bus_class,
        )
        .order_by(FareChart.priority.desc())
        .limit(1)
    )
    row = (await db.execute(stmt)).first()
    if not row:
        raise HTTPException(status_code=404, detail="No fare rule configured for this segment")
    rule, chart = row
    return {
        "fare_poisha": rule.fare_poisha,
        "chart_name": chart.name,
        "is_eid_special": chart.is_eid_special,
        "priority": chart.priority,
    }


@router.get("/discount-policies")
async def list_discount_policies(_: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(DiscountPolicy).order_by(DiscountPolicy.role_code))).scalars().all()
    return [
        {
            "role_code": p.role_code,
            "max_percent": p.max_percent,
            "max_amount_poisha": p.max_amount_poisha,
            "requires_approval": p.requires_approval,
        }
        for p in rows
    ]


@router.put("/discount-policies")
async def upsert_discount_policy(
    body: DiscountPolicyUpsert,
    request: Request,
    actor: User = Depends(require_roles("ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    row = (
        await db.execute(select(DiscountPolicy).where(DiscountPolicy.role_code == body.role_code))
    ).scalar_one_or_none()
    if row:
        row.max_percent = body.max_percent
        row.max_amount_poisha = body.max_amount_poisha
        row.requires_approval = body.requires_approval
    else:
        row = DiscountPolicy(**body.model_dump())
        db.add(row)
    await write_audit_log(
        db,
        actor_id=actor.id,
        action="DISCOUNT_POLICY_UPDATED",
        entity_type="discount_policy",
        entity_id=body.role_code,
        after_json=body.model_dump(),
        request=request,
    )
    await db.commit()
    return body.model_dump()
