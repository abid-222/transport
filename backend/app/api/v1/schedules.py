import uuid
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_roles, write_audit_log
from app.core.database import get_db
from app.models.auth import User
from app.models.booking import BookingSeat, ScheduleTemplate, Trip, TripCrewAssignment
from app.models.fleet import Bus, BusDocument, BusType, CrewLeave, CrewMember, CrewRestOverride
from app.models.master import Route, RouteStop, Terminal

router = APIRouter(prefix="/schedules", tags=["schedules"])
DHAKA_TZ = ZoneInfo("Asia/Dhaka")


class ScheduleTemplateCreate(BaseModel):
    route_id: uuid.UUID
    bus_type_id: uuid.UUID
    departure_time_local: str  # HH:MM
    days_of_week_mask: int = 127
    rotation_group: str | None = None


class GenerateTripsRequest(BaseModel):
    service_date: date


class SpecialTripCreate(BaseModel):
    route_id: uuid.UUID
    bus_type_id: uuid.UUID
    service_date: date
    departure_utc: datetime
    trip_kind: str = "SPECIAL"  # SPECIAL | STANDBY
    bay_no: str | None = None
    origin_terminal_id: uuid.UUID | None = None
    bus_id: uuid.UUID | None = None
    driver_id: uuid.UUID | None = None
    supervisor_id: uuid.UUID | None = None
    helper_id: uuid.UUID | None = None


class AssignBusRequest(BaseModel):
    bus_id: uuid.UUID


class AssignCrewRequest(BaseModel):
    crew_id: uuid.UUID
    role_on_trip: str  # DRIVER_1 | DRIVER_2 | SUPERVISOR | HELPER
    override_rest: bool = False
    override_reason: str | None = None


@router.get("/templates")
async def list_templates(_: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(ScheduleTemplate))).scalars().all()
    return [
        {
            "id": str(s.id),
            "route_id": str(s.route_id),
            "bus_type_id": str(s.bus_type_id),
            "departure_time_local": s.departure_time_local,
            "days_of_week_mask": s.days_of_week_mask,
            "rotation_group": s.rotation_group,
            "is_active": s.is_active,
        }
        for s in rows
    ]


@router.post("/templates", status_code=status.HTTP_201_CREATED)
async def create_template(
    body: ScheduleTemplateCreate,
    _: User = Depends(require_roles("central_dispatcher", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    tpl = ScheduleTemplate(**body.model_dump())
    db.add(tpl)
    await db.commit()
    return {"id": str(tpl.id)}


@router.delete("/templates/{template_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_template(
    template_id: uuid.UUID,
    _: User = Depends(require_roles("central_dispatcher", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    tpl = (await db.execute(select(ScheduleTemplate).where(ScheduleTemplate.id == template_id))).scalar_one_or_none()
    if not tpl:
        raise HTTPException(status_code=404, detail="Template not found")
    await db.delete(tpl)
    await db.commit()


@router.post("/generate", status_code=status.HTTP_201_CREATED)
async def generate_daily_trips(
    body: GenerateTripsRequest,
    _: User = Depends(require_roles("central_dispatcher", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    weekday_bit = 1 << body.service_date.weekday()
    templates = (
        await db.execute(select(ScheduleTemplate).where(ScheduleTemplate.is_active.is_(True)))
    ).scalars().all()

    created_ids: list[str] = []
    for tpl in templates:
        if not (tpl.days_of_week_mask & weekday_bit):
            continue
        existing = (
            await db.execute(
                select(Trip).where(
                    Trip.schedule_id == tpl.id,
                    Trip.service_date == body.service_date,
                )
            )
        ).scalar_one_or_none()
        if existing:
            continue

        route = (await db.execute(select(Route).where(Route.id == tpl.route_id))).scalar_one()
        hh, mm = map(int, tpl.departure_time_local.split(":"))
        local_dt = datetime.combine(body.service_date, time(hh, mm), tzinfo=DHAKA_TZ)
        dep_utc = local_dt.astimezone(timezone.utc)
        arr_utc = dep_utc + timedelta(minutes=route.estimated_duration_min)

        trip = Trip(
            schedule_id=tpl.id,
            route_id=tpl.route_id,
            bus_type_id=tpl.bus_type_id,
            service_date=body.service_date,
            departure_utc=dep_utc,
            arrival_utc_est=arr_utc,
            trip_kind="REGULAR",
            status="SCHEDULED",
        )
        db.add(trip)
        await db.flush()
        created_ids.append(str(trip.id))

    await db.commit()
    return {"created_count": len(created_ids), "trip_ids": created_ids}


@router.post("/trips", status_code=status.HTTP_201_CREATED)
async def create_special_trip(
    body: SpecialTripCreate,
    _: User = Depends(require_roles("central_dispatcher", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    route = (await db.execute(select(Route).where(Route.id == body.route_id))).scalar_one_or_none()
    if not route:
        raise HTTPException(status_code=404, detail="Route not found")

    if body.bus_id:
        bus = (await db.execute(select(Bus).where(Bus.id == body.bus_id))).scalar_one_or_none()
        if not bus:
            raise HTTPException(status_code=404, detail="Bus not found")
        if bus.status != "FIT":
            raise HTTPException(status_code=400, detail=f"Bus {bus.registration_no} is {bus.status}, must be FIT")

    dep = body.departure_utc
    if dep.tzinfo is None:
        dep = dep.replace(tzinfo=timezone.utc)
    trip = Trip(
        route_id=body.route_id,
        bus_type_id=body.bus_type_id,
        bus_id=body.bus_id,
        service_date=body.service_date,
        departure_utc=dep,
        arrival_utc_est=dep + timedelta(minutes=route.estimated_duration_min),
        trip_kind=body.trip_kind,
        bay_no=body.bay_no,
        status="SCHEDULED",
    )
    db.add(trip)
    await db.flush()

    crew_pairs = [
        (body.driver_id, "DRIVER_1"),
        (body.supervisor_id, "SUPERVISOR"),
        (body.helper_id, "HELPER"),
    ]
    for cid, role_on_trip in crew_pairs:
        if not cid:
            continue
        cm = (await db.execute(select(CrewMember).where(CrewMember.id == cid))).scalar_one_or_none()
        if not cm:
            raise HTTPException(status_code=404, detail=f"Crew member not found for {role_on_trip}")
        if role_on_trip == "DRIVER_1" and cm.licence_valid_to and cm.licence_valid_to < date.today():
            raise HTTPException(status_code=400, detail=f"Driver {cm.full_name} licence expired")
        db.add(TripCrewAssignment(trip_id=trip.id, crew_id=cid, role_on_trip=role_on_trip))

    await db.commit()
    return {"id": str(trip.id), "trip_kind": trip.trip_kind}


@router.get("/trips")
async def list_trips(
    service_date: date | None = None,
    _: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Trip).order_by(Trip.departure_utc.asc())
    if service_date:
        stmt = stmt.where(Trip.service_date == service_date)
    trips = (await db.execute(stmt)).scalars().all()

    # Auto-materialize up to 10 fixed daily trips if user selects a future date with 0 trips
    if service_date and len(trips) == 0 and service_date >= datetime.now(DHAKA_TZ).date():
        weekday_bit = 1 << service_date.weekday()
        templates = (
            await db.execute(select(ScheduleTemplate).where(ScheduleTemplate.is_active.is_(True)))
        ).scalars().all()
        routes_map = {r.id: r for r in (await db.execute(select(Route))).scalars().all()}
        created_any = False
        for tpl in templates[:10]:
            if not (tpl.days_of_week_mask & weekday_bit):
                continue
            rt = routes_map.get(tpl.route_id)
            if not rt:
                continue
            hh, mm = map(int, tpl.departure_time_local.split(":"))
            local_dt = datetime.combine(service_date, time(hh, mm), tzinfo=DHAKA_TZ)
            dep_utc = local_dt.astimezone(timezone.utc)
            db.add(
                Trip(
                    schedule_id=tpl.id,
                    route_id=tpl.route_id,
                    bus_type_id=tpl.bus_type_id,
                    service_date=service_date,
                    departure_utc=dep_utc,
                    arrival_utc_est=dep_utc + timedelta(minutes=rt.estimated_duration_min),
                    trip_kind="REGULAR",
                    status="SCHEDULED",
                )
            )
            created_any = True
        if created_any:
            await db.commit()
            trips = (await db.execute(stmt)).scalars().all()

    routes = {r.id: r for r in (await db.execute(select(Route))).scalars().all()}
    terminals = {tm.id: tm for tm in (await db.execute(select(Terminal))).scalars().all()}
    bus_types = {bt.id: bt for bt in (await db.execute(select(BusType))).scalars().all()}
    buses = {b.id: b for b in (await db.execute(select(Bus))).scalars().all()}
    all_stops = (await db.execute(select(RouteStop).order_by(RouteStop.sequence_no))).scalars().all()
    seat_counts_rows = (
        await db.execute(
            select(BookingSeat.trip_id, func.count(BookingSeat.id))
            .where(BookingSeat.status.in_(["CONFIRMED", "HELD", "PHONE_HOLD"]))
            .group_by(BookingSeat.trip_id)
        )
    ).all()
    booked_by_trip: dict[uuid.UUID, int] = {row[0]: int(row[1]) for row in seat_counts_rows}
    now_utc = datetime.now(timezone.utc)
    stops_by_route: dict[uuid.UUID, list[dict]] = {}
    for st in all_stops:
        tm = terminals.get(st.terminal_id)
        stops_by_route.setdefault(st.route_id, []).append(
            {
                "sequence_no": st.sequence_no,
                "terminal_id": str(st.terminal_id),
                "terminal_name": tm.name if tm else "Stop",
                "city": tm.city if tm else "",
                "latitude": tm.latitude if tm else None,
                "longitude": tm.longitude if tm else None,
                "offset_minutes": st.offset_minutes,
                "distance_from_origin_km": st.distance_from_origin_km,
                "stop_type": st.stop_type,
            }
        )

    out = []
    for t in trips:
        rt = routes.get(t.route_id)
        bt = bus_types.get(t.bus_type_id)
        bus = buses.get(t.bus_id) if t.bus_id else None
        total_seats = bt.total_seats if bt else 40
        booked_seats = booked_by_trip.get(t.id, 0)
        occupancy_pct = round((booked_seats / max(1, total_seats)) * 100.0, 1)
        dep_utc = t.departure_utc.replace(tzinfo=timezone.utc) if t.departure_utc.tzinfo is None else t.departure_utc
        hours_left = (dep_utc - now_utc).total_seconds() / 3600.0

        omit_prob = 0
        if t.status == "SCHEDULED":
            if hours_left <= 2 and occupancy_pct < 35:
                omit_prob = 85
            elif hours_left <= 4 and occupancy_pct < 30:
                omit_prob = 65
            elif hours_left <= 8 and occupancy_pct < 50:
                omit_prob = 35
            if booked_seats * 50000 < 600000 and hours_left <= 6:
                omit_prob = min(95, omit_prob + 10)
        omit_risk_label = "HIGH" if omit_prob >= 65 else ("MEDIUM" if omit_prob >= 35 else "LOW")

        out.append(
            {
                "id": str(t.id),
                "route_id": str(t.route_id),
                "route_code": rt.code if rt else "",
                "route_name": rt.name if rt else "Unknown Route",
                "origin_terminal_id": str(rt.origin_terminal_id) if rt else None,
                "origin_terminal_name": (
                    terminals[rt.origin_terminal_id].name
                    if rt and rt.origin_terminal_id in terminals
                    else ""
                ),
                "bus_type_id": str(t.bus_type_id),
                "bus_type_name": bt.name if bt else "",
                "bus_class": bt.bus_class if bt else "NON_AC",
                "bus_id": str(t.bus_id) if t.bus_id else None,
                "bus_registration_no": bus.registration_no if bus else None,
                "stops": stops_by_route.get(t.route_id, []),
                "service_date": t.service_date.isoformat(),
                "departure_utc": t.departure_utc.isoformat(),
                "arrival_utc_est": t.arrival_utc_est.isoformat(),
                "trip_kind": t.trip_kind,
                "status": t.status,
                "bay_no": t.bay_no,
                "serial_no": t.serial_no,
                "total_seats": total_seats,
                "booked_seats": booked_seats,
                "occupancy_pct": occupancy_pct,
                "omit_probability": omit_prob,
                "omit_risk_label": omit_risk_label,
            }
        )
    return out


@router.get("/trips/{trip_id}/crew")
async def get_trip_crew(
    trip_id: uuid.UUID,
    _: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(select(TripCrewAssignment).where(TripCrewAssignment.trip_id == trip_id))
    ).scalars().all()
    crew_map = {c.id: c for c in (await db.execute(select(CrewMember))).scalars().all()}
    return [
        {
            "id": str(a.id),
            "crew_id": str(a.crew_id),
            "full_name": crew_map[a.crew_id].full_name if a.crew_id in crew_map else "Unknown",
            "phone": crew_map[a.crew_id].phone if a.crew_id in crew_map else "",
            "role_on_trip": a.role_on_trip,
        }
        for a in rows
    ]


class TripUpdate(BaseModel):
    service_date: date | None = None
    departure_utc: datetime | None = None
    bay_no: str | None = None
    trip_kind: str | None = None
    status: str | None = None


@router.patch("/trips/{trip_id}")
async def update_trip(
    trip_id: uuid.UUID,
    body: TripUpdate,
    _: User = Depends(require_roles("central_dispatcher", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    trip = (await db.execute(select(Trip).where(Trip.id == trip_id))).scalar_one_or_none()
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    if body.service_date is not None:
        trip.service_date = body.service_date
    if body.departure_utc is not None:
        dep = body.departure_utc
        if dep.tzinfo is None:
            dep = dep.replace(tzinfo=timezone.utc)
        trip.departure_utc = dep
        route = (await db.execute(select(Route).where(Route.id == trip.route_id))).scalar_one_or_none()
        dur = route.estimated_duration_min if route else 300
        trip.arrival_utc_est = dep + timedelta(minutes=dur)
    if body.bay_no is not None:
        trip.bay_no = body.bay_no
    if body.trip_kind is not None:
        trip.trip_kind = body.trip_kind
    if body.status is not None:
        trip.status = body.status
    await db.commit()
    return {"id": str(trip.id), "status": trip.status}


@router.delete("/trips/{trip_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_trip(
    trip_id: uuid.UUID,
    _: User = Depends(require_roles("central_dispatcher", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    trip = (await db.execute(select(Trip).where(Trip.id == trip_id))).scalar_one_or_none()
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    await db.delete(trip)
    await db.commit()


@router.post("/trips/{trip_id}/assign-bus")
async def assign_bus_to_trip(
    trip_id: uuid.UUID,
    body: AssignBusRequest,
    request: Request,
    actor: User = Depends(require_roles("central_dispatcher", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    trip = (await db.execute(select(Trip).where(Trip.id == trip_id))).scalar_one_or_none()
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    bus = (await db.execute(select(Bus).where(Bus.id == body.bus_id))).scalar_one_or_none()
    if not bus:
        raise HTTPException(status_code=404, detail="Bus not found")

    if bus.status != "FIT":
        raise HTTPException(status_code=400, detail=f"Bus {bus.registration_no} is {bus.status}, must be FIT")

    docs = (await db.execute(select(BusDocument).where(BusDocument.bus_id == bus.id))).scalars().all()
    expired = [d.doc_type for d in docs if d.valid_to < trip.service_date]
    if expired:
        raise HTTPException(
            status_code=400,
            detail=f"Bus has expired documents for {trip.service_date}: {', '.join(expired)}",
        )

    trip.bus_id = bus.id
    await write_audit_log(
        db,
        actor_id=actor.id,
        action="TRIP_BUS_ASSIGNED",
        entity_type="trip",
        entity_id=str(trip.id),
        after_json={"bus_id": str(bus.id), "registration_no": bus.registration_no},
        request=request,
    )
    await db.commit()
    return {"trip_id": str(trip.id), "bus_id": str(bus.id)}


@router.post("/trips/{trip_id}/assign-crew")
async def assign_crew_to_trip(
    trip_id: uuid.UUID,
    body: AssignCrewRequest,
    request: Request,
    actor: User = Depends(require_roles("crew_roster", "central_dispatcher", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    trip = (await db.execute(select(Trip).where(Trip.id == trip_id))).scalar_one_or_none()
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    crew = (await db.execute(select(CrewMember).where(CrewMember.id == body.crew_id))).scalar_one_or_none()
    if not crew or not crew.is_active:
        raise HTTPException(status_code=404, detail="Crew member not found or inactive")

    # Check approved leave
    leaves = (
        await db.execute(
            select(CrewLeave).where(
                CrewLeave.crew_id == crew.id,
                CrewLeave.leave_from <= trip.service_date,
                CrewLeave.leave_to >= trip.service_date,
            )
        )
    ).scalars().all()
    if leaves:
        raise HTTPException(status_code=400, detail="Crew member is on leave on this service date")

    # Driver-specific compliance: licence + rest hours
    if body.role_on_trip in {"DRIVER_1", "DRIVER_2"}:
        if not crew.licence_valid_to or crew.licence_valid_to < trip.service_date:
            raise HTTPException(status_code=400, detail="Driver licence is missing or expired")

        if crew.rest_until:
            rest_until = (
                crew.rest_until.replace(tzinfo=timezone.utc)
                if crew.rest_until.tzinfo is None
                else crew.rest_until
            )
            dep_utc = (
                trip.departure_utc.replace(tzinfo=timezone.utc)
                if trip.departure_utc.tzinfo is None
                else trip.departure_utc
            )
            if rest_until > dep_utc:
                actor_roles = {r.code for r in actor.roles}
                if not body.override_rest:
                    raise HTTPException(
                        status_code=400,
                        detail="Driver has insufficient rest hours before departure",
                    )
                if not actor_roles.intersection({"ops_manager", "super_admin"}):
                    raise HTTPException(
                        status_code=403,
                        detail="Only Operations Manager can override driver rest rule",
                    )
                if not body.override_reason or len(body.override_reason.strip()) < 5:
                    raise HTTPException(
                        status_code=400,
                        detail="Override reason is required (min 5 characters)",
                    )
                db.add(
                    CrewRestOverride(
                        crew_id=crew.id,
                        trip_id=trip.id,
                        overridden_by=actor.id,
                        reason=body.override_reason.strip(),
                    )
                )
                await write_audit_log(
                    db,
                    actor_id=actor.id,
                    action="CREW_REST_OVERRIDDEN",
                    entity_type="trip",
                    entity_id=str(trip.id),
                    reason=body.override_reason.strip(),
                    after_json={"crew_id": str(crew.id), "role": body.role_on_trip},
                    request=request,
                )

    assignment = TripCrewAssignment(
        trip_id=trip.id,
        crew_id=crew.id,
        role_on_trip=body.role_on_trip,
        assigned_by=actor.id,
        assigned_at=datetime.now(timezone.utc),
    )
    db.add(assignment)
    await db.commit()

    # Check long-trip 2-driver requirement
    route = (await db.execute(select(Route).where(Route.id == trip.route_id))).scalar_one()
    assigned_drivers = (
        await db.execute(
            select(TripCrewAssignment).where(
                TripCrewAssignment.trip_id == trip.id,
                TripCrewAssignment.role_on_trip.in_(["DRIVER_1", "DRIVER_2"]),
            )
        )
    ).scalars().all()
    needs_second_driver = route.is_long_trip and len(assigned_drivers) < 2

    return {
        "trip_id": str(trip.id),
        "crew_id": str(crew.id),
        "role_on_trip": body.role_on_trip,
        "needs_second_driver": needs_second_driver,
    }
