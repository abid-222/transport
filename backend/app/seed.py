"""Demo seed script: 10 routes, 10 bus types, sample buses, staff for all 11 roles, and trips."""
import asyncio
from datetime import date, datetime, timedelta, timezone
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import AsyncSessionLocal
from app.core.security import hash_password
from app.models.auth import ROLE_CODES, Role, User
from app.models.booking import ScheduleTemplate, Trip
from app.models.fleet import Bus, BusSeat, BusType, CrewMember, Owner
from app.models.master import Counter, CounterArea, FareChart, FareRule, Route, RouteStop, Terminal

DEMO_ROUTES = [
    ("DHK-CTG", "[DEMO] Dhaka - Chattogram", "DHK", "CTG", 250.0, 360),
    ("CTG-DHK", "[DEMO] Chattogram - Dhaka", "CTG", "DHK", 250.0, 360),
    ("DHK-COX", "[DEMO] Dhaka - Cox's Bazar", "DHK", "COX", 400.0, 540),
    ("COX-DHK", "[DEMO] Cox's Bazar - Dhaka", "COX", "DHK", 400.0, 540),
    ("DHK-SYL", "[DEMO] Dhaka - Sylhet", "DHK", "SYL", 240.0, 330),
    ("SYL-DHK", "[DEMO] Sylhet - Dhaka", "SYL", "DHK", 240.0, 330),
    ("DHK-RAJ", "[DEMO] Dhaka - Rajshahi", "DHK", "RAJ", 255.0, 360),
    ("RAJ-DHK", "[DEMO] Rajshahi - Dhaka", "RAJ", "DHK", 255.0, 360),
    ("DHK-KHL", "[DEMO] Dhaka - Khulna", "DHK", "KHL", 215.0, 300),
    ("KHL-DHK", "[DEMO] Khulna - Dhaka", "KHL", "DHK", 215.0, 300),
    ("DHK-RNG", "[DEMO] Dhaka - Rangpur", "DHK", "RNG", 300.0, 420),
    ("RNG-DHK", "[DEMO] Rangpur - Dhaka", "RNG", "DHK", 300.0, 420),
    ("DHK-BAR", "[DEMO] Dhaka - Barishal", "DHK", "BAR", 170.0, 240),
    ("BAR-DHK", "[DEMO] Barishal - Dhaka", "BAR", "DHK", 170.0, 240),
    ("DHK-BOG", "[DEMO] Dhaka - Bogura", "DHK", "BOG", 195.0, 270),
    ("BOG-DHK", "[DEMO] Bogura - Dhaka", "BOG", "DHK", 195.0, 270),
    ("DHK-JES", "[DEMO] Dhaka - Jashore", "DHK", "JES", 190.0, 260),
    ("JES-DHK", "[DEMO] Jashore - Dhaka", "JES", "DHK", 190.0, 260),
    ("DHK-MYM", "[DEMO] Dhaka - Mymensingh", "DHK", "MYM", 120.0, 180),
    ("MYM-DHK", "[DEMO] Mymensingh - Dhaka", "MYM", "DHK", 120.0, 180),
]

DEMO_BUS_TYPES = [
    ("NAC-40", "[DEMO] Hino 1J Non-AC 40", "NON_AC", "2x2", 40, False),
    ("NAC-44", "[DEMO] Ashok Leyland Non-AC 44", "NON_AC", "2x2", 44, False),
    ("AC-36", "[DEMO] Hyundai Universe AC 36", "AC", "2x2", 36, False),
    ("AC-40", "[DEMO] Scania AC 40", "AC", "2x2", 40, False),
    ("BIZ-28", "[DEMO] Mercedes Business 2x1 28", "AC", "2x1", 28, False),
    ("BIZ-30", "[DEMO] Volvo 9400 2x1 30", "AC", "2x1", 30, False),
    ("SLP-30", "[DEMO] MAN Sleeper Coach 30", "SLEEPER", "SLEEPER", 30, True),
    ("SLP-36", "[DEMO] Double-Deck Sleeper 36", "SLEEPER", "SLEEPER", 36, True),
    ("MINI-24", "[DEMO] Coaster Mini AC 24", "AC", "2x1", 24, False),
    ("ECO-42", "[DEMO] Eicher Non-AC 42", "NON_AC", "2x2", 42, False),
]


async def seed_database(session: AsyncSession) -> dict:
    # 1. Roles
    role_map: dict[str, Role] = {}
    for code in ROLE_CODES:
        r = (await session.execute(select(Role).where(Role.code == code))).scalar_one_or_none()
        if not r:
            r = Role(code=code, name=code.replace("_", " ").title())
            session.add(r)
            await session.flush()
        role_map[code] = r

    # 2. Terminals + Counter (with real Bangladesh GPS coordinates)
    cities = {
        "DHK": ("Dhaka", "Gabtoli Bus Terminal", 23.7837, 90.3442),
        "CTG": ("Chattogram", "Dampara Counter", 22.3475, 91.8123),
        "COX": ("Cox's Bazar", "Kolatoli Terminal", 21.4272, 92.0058),
        "SYL": ("Sylhet", "Kodomtoli Terminal", 24.8864, 91.8807),
        "RAJ": ("Rajshahi", "Shiroil Terminal", 24.3745, 88.6042),
        "KHL": ("Khulna", "Sonadanga Terminal", 22.8150, 89.5450),
        "RNG": ("Rangpur", "Kamalkachna Terminal", 25.7439, 89.2752),
        "BAR": ("Barishal", "Nathullabad Terminal", 22.7010, 90.3535),
        "BOG": ("Bogura", "Satmatha Terminal", 24.8465, 89.3773),
        "JES": ("Jashore", "Monihar Terminal", 23.1664, 89.2081),
        "MYM": ("Mymensingh", "Maskanda Terminal", 24.7471, 90.4203),
    }
    term_map: dict[str, Terminal] = {}
    for code, (city, name, lat, lng) in cities.items():
        t = (await session.execute(select(Terminal).where(Terminal.code == code))).scalar_one_or_none()
        if not t:
            t = Terminal(code=code, name=f"[DEMO] {name}", city=city, latitude=lat, longitude=lng)
            session.add(t)
            await session.flush()
        else:
            t.latitude = lat
            t.longitude = lng
        term_map[code] = t

    ctr = (await session.execute(select(Counter).where(Counter.code == "GAB-01"))).scalar_one_or_none()
    if not ctr:
        area = CounterArea(terminal_id=term_map["DHK"].id, name="[DEMO] Gabtoli Main")
        session.add(area)
        await session.flush()
        ctr = Counter(counter_area_id=area.id, code="GAB-01", name="[DEMO] Gabtoli Counter 1")
        session.add(ctr)
        await session.flush()

    # 3. Demo staff for all 11 roles (password: DemoPass123!)
    pw_hash = hash_password("DemoPass123!")
    for idx, code in enumerate(ROLE_CODES):
        email = f"{code}@demo.deshline.bd"
        u = (await session.execute(select(User).where(User.email == email))).scalar_one_or_none()
        if not u:
            u = User(
                email=email,
                phone=f"017990000{idx:02d}",
                full_name=f"[DEMO] {code.replace('_', ' ').title()}",
                password_hash=pw_hash,
                counter_id=ctr.id if code in {"counter_manager", "booking_clerk"} else None,
                roles=[role_map[code]],
            )
            session.add(u)

    # 4. 10 Routes + FareChart
    chart = (await session.execute(select(FareChart).where(FareChart.name == "[DEMO] Standard 2026"))).scalar_one_or_none()
    if not chart:
        chart = FareChart(
            name="[DEMO] Standard 2026",
            effective_from=date(2026, 1, 1),
            effective_to=date(2027, 12, 31),
            priority=1,
            max_non_ac_rate_per_km_poisha=220,
        )
        session.add(chart)
        await session.flush()

    route_objs: list[Route] = []
    for code, name, orig, dest, dist, dur in DEMO_ROUTES:
        rt = (await session.execute(select(Route).where(Route.code == code))).scalar_one_or_none()
        if not rt:
            rt = Route(
                code=code,
                name=name,
                origin_terminal_id=term_map[orig].id,
                destination_terminal_id=term_map[dest].id,
                distance_km=dist,
                estimated_duration_min=dur,
                is_long_trip=(dist >= 250 or dur >= 360),
            )
            session.add(rt)
            await session.flush()
            session.add(RouteStop(route_id=rt.id, terminal_id=term_map[orig].id, sequence_no=1, stop_type="BOARDING", offset_minutes=0, distance_from_origin_km=0))
            session.add(RouteStop(route_id=rt.id, terminal_id=term_map[dest].id, sequence_no=2, stop_type="BOARDING", offset_minutes=dur, distance_from_origin_km=dist))
            session.add(FareRule(fare_chart_id=chart.id, route_id=rt.id, from_stop_seq=1, to_stop_seq=2, bus_class="NON_AC", fare_poisha=int(dist * 200)))
            session.add(FareRule(fare_chart_id=chart.id, route_id=rt.id, from_stop_seq=1, to_stop_seq=2, bus_class="AC", fare_poisha=int(dist * 450)))
        route_objs.append(rt)

    # 5. 10 Bus Types + Owner + Sample Buses + Crew
    owner = (await session.execute(select(Owner).where(Owner.name == "[DEMO] DeshLine Fleet"))).scalar_one_or_none()
    if not owner:
        owner = Owner(name="[DEMO] DeshLine Fleet", phone="01700000000", is_company_owned=True)
        session.add(owner)
        await session.flush()

    bt_objs: list[BusType] = []
    for idx, (code, name, bclass, ltype, seats_cnt, upper) in enumerate(DEMO_BUS_TYPES):
        bt = (await session.execute(select(BusType).where(BusType.code == code))).scalar_one_or_none()
        if not bt:
            bt = BusType(
                code=code,
                name=name,
                bus_class=bclass,
                layout_type=ltype,
                total_seats=seats_cnt,
                has_upper_deck=upper,
                layout_json={"rows": 10, "cols": 4 if ltype == "2x2" else 3},
            )
            session.add(bt)
            await session.flush()
            cols = 4 if ltype == "2x2" else 3
            lower_count = seats_cnt // 2 if upper else seats_cnt
            for s_idx in range(seats_cnt):
                is_upper = upper and s_idx >= lower_count
                deck = "UPPER" if is_upper else "LOWER"
                local_idx = (s_idx - lower_count) if is_upper else s_idx
                r_no = (local_idx // cols) + 1
                c_no = (local_idx % cols) + 1
                row_letter = chr(64 + ((r_no - 1) % 26) + 1)
                label = f"U-{row_letter}{c_no}" if is_upper else f"{row_letter}{c_no}"
                session.add(BusSeat(bus_type_id=bt.id, seat_label=label, deck=deck, row_no=r_no, col_no=c_no))
            reg = f"DM-BA-11-{1000 + idx}"
            session.add(Bus(registration_no=reg, bus_type_id=bt.id, owner_id=owner.id, odometer_km=35000 + idx * 1000, status="FIT"))
        bt_objs.append(bt)

    extra_crew = [
        ("[DEMO] Rafiq Driver", "01788000001", "DRIVER", "DL-DEMO-01", date(2028, 6, 1), 3000000),
        ("[DEMO] Karim Driver", "01788000002", "DRIVER", "DL-DEMO-02", date(2028, 9, 15), 3100000),
        ("[DEMO] Salam Driver", "01788000003", "DRIVER", "DL-DEMO-03", date(2029, 1, 20), 3200000),
        ("[DEMO] Hasan Supervisor", "01788000004", "SUPERVISOR", None, None, 2200000),
        ("[DEMO] Jabbar Supervisor", "01788000005", "SUPERVISOR", None, None, 2200000),
        ("[DEMO] Mizan Helper", "01788000006", "HELPER", None, None, 1500000),
        ("[DEMO] Sumon Helper", "01788000007", "HELPER", None, None, 1500000),
    ]
    for full_name, phone, crole, lic, lic_exp, sal in extra_crew:
        if not (await session.execute(select(CrewMember).where(CrewMember.phone == phone))).scalar_one_or_none():
            session.add(CrewMember(full_name=full_name, phone=phone, crew_role=crole, licence_no=lic, licence_valid_to=lic_exp, base_salary_poisha=sal))

    extra_buses = [
        ("DM-BA-11-2001", bt_objs[0].id, 42000),
        ("DM-BA-11-2002", bt_objs[2].id if len(bt_objs) > 2 else bt_objs[0].id, 28500),
    ]
    for reg, btid, odo in extra_buses:
        if not (await session.execute(select(Bus).where(Bus.registration_no == reg))).scalar_one_or_none():
            session.add(Bus(registration_no=reg, bus_type_id=btid, owner_id=owner.id, odometer_km=odo, status="FIT"))

    # 6. Fixed Daily Route Templates (6 fixed daily departures for EVERY route)
    existing_tpl_pairs = {
        (t.route_id, t.departure_time_local)
        for t in (await session.execute(select(ScheduleTemplate))).scalars().all()
    }
    daily_slots = ["06:30", "09:00", "12:30", "15:30", "20:30", "23:00"]
    all_templates: list[ScheduleTemplate] = []
    for r_idx, rt in enumerate(route_objs):
        for s_idx, dep_str in enumerate(daily_slots):
            if (rt.id, dep_str) not in existing_tpl_pairs:
                tpl = ScheduleTemplate(
                    route_id=rt.id,
                    bus_type_id=bt_objs[(r_idx + s_idx) % len(bt_objs)].id,
                    departure_time_local=dep_str,
                    days_of_week_mask=127,
                    rotation_group="FIXED_DAILY",
                    is_active=True,
                )
                session.add(tpl)
                all_templates.append(tpl)
    await session.flush()

    # Reload all templates to ensure all 6 per route are materialized for Today + next 2 days
    active_templates = (
        await session.execute(select(ScheduleTemplate).where(ScheduleTemplate.is_active.is_(True)))
    ).scalars().all()
    routes_by_id = {r.id: r for r in route_objs}

    # 7. Ensure 6 Fixed Trips per route per day for Today + Next 2 Days
    today = datetime.now(timezone.utc).date()
    for day_offset in range(3):
        svc_date = today + timedelta(days=day_offset)
        existing_pairs = {
            (t.route_id, t.schedule_id)
            for t in (await session.execute(select(Trip).where(Trip.service_date == svc_date))).scalars().all()
        }
        for t_idx, tpl in enumerate(active_templates):
            if (tpl.route_id, tpl.id) in existing_pairs:
                continue
            rt = routes_by_id.get(tpl.route_id)
            if not rt:
                continue
            hh, mm = map(int, tpl.departure_time_local.split(":"))
            if day_offset == 0 and t_idx < 3:
                dep = datetime.now(timezone.utc) + timedelta(minutes=40 + t_idx * 35)
            else:
                dep = datetime.combine(svc_date, datetime.min.time(), tzinfo=timezone.utc) + timedelta(hours=hh - 6, minutes=mm)
            session.add(
                Trip(
                    schedule_id=tpl.id,
                    route_id=tpl.route_id,
                    bus_type_id=tpl.bus_type_id,
                    service_date=svc_date,
                    departure_utc=dep,
                    arrival_utc_est=dep + timedelta(minutes=rt.estimated_duration_min),
                    trip_kind="REGULAR",
                    bay_no=f"Bay-{(t_idx % 6) + 1}",
                    status="SCHEDULED",
                )
            )

    today_trips = (await session.execute(select(Trip).where(Trip.service_date == today))).scalars().all()
    has_special_today = any(t.trip_kind == "SPECIAL" for t in today_trips)
    if not has_special_today:
        dep_sp = datetime.now(timezone.utc) + timedelta(minutes=110)
        session.add(
            Trip(
                route_id=route_objs[0].id,
                bus_type_id=bt_objs[2].id if len(bt_objs) > 2 else bt_objs[0].id,
                service_date=today,
                departure_utc=dep_sp,
                arrival_utc_est=dep_sp + timedelta(minutes=route_objs[0].estimated_duration_min),
                trip_kind="SPECIAL",
                bay_no="Bay-E1",
                status="SCHEDULED",
            )
        )

    await session.commit()
    return {"routes": len(route_objs), "bus_types": len(bt_objs), "roles": len(role_map)}


if __name__ == "__main__":
    async def _run():
        async with AsyncSessionLocal() as s:
            res = await seed_database(s)
            print("Seeded:", res)

    asyncio.run(_run())
