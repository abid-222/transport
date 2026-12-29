from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_roles
from app.core.database import get_db
from app.models.auth import User
from app.models.booking import Booking, BookingSeat, Trip
from app.models.finance import TripExpense
from app.models.fleet import BusDocument, BusType, CrewMember
from app.models.ops import DepartureSerial, Parcel

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


def compute_trip_risk_score(booked_pct: float, hours_to_departure: float, est_cost_poisha: int, est_rev_poisha: int) -> dict:
    """Rule-based risk score (0-100). Suggests action; a person decides."""
    score = 0
    if hours_to_departure <= 4 and booked_pct < 30:
        score += 55
    elif hours_to_departure <= 8 and booked_pct < 50:
        score += 35
    if est_rev_poisha < est_cost_poisha:
        score += 35
    score = min(100, score)
    suggestion = "CONSIDER_MERGE_OR_STANDBY" if score >= 60 else ("MONITOR" if score >= 30 else "OK")
    return {"risk_score": score, "suggestion": suggestion}


@router.get("/summary")
async def executive_summary(
    _: User = Depends(require_roles("super_admin", "ops_manager", "central_dispatcher", "accounts")),
    db: AsyncSession = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    today = now.date()

    confirmed_bookings = (await db.execute(select(Booking).where(Booking.status == "CONFIRMED"))).scalars().all()
    ticket_sales_poisha = sum(b.total_poisha for b in confirmed_bookings)

    parcels = (await db.execute(select(Parcel))).scalars().all()
    parcel_sales_poisha = sum(p.charge_poisha for p in parcels)

    approved_expenses = (await db.execute(select(TripExpense).where(TripExpense.status == "APPROVED"))).scalars().all()
    expenses_poisha = sum(e.amount_poisha for e in approved_expenses)

    delays = (await db.execute(select(DepartureSerial).where(DepartureSerial.delay_minutes > 15))).scalars().all()

    docs = (await db.execute(select(BusDocument))).scalars().all()
    expiring_docs = sum(1 for d in docs if (d.valid_to - today).days <= 30)
    crew = (await db.execute(select(CrewMember).where(CrewMember.licence_valid_to.is_not(None)))).scalars().all()
    expiring_licences = sum(1 for c in crew if c.licence_valid_to and (c.licence_valid_to - today).days <= 30)

    trips = (await db.execute(select(Trip).where(Trip.status == "SCHEDULED"))).scalars().all()
    bus_types = {bt.id: bt.total_seats for bt in (await db.execute(select(BusType))).scalars().all()}

    risk_trips = []
    total_seats_cap = 0
    total_seats_sold = 0
    for t in trips[:20]:
        cap = bus_types.get(t.bus_type_id, 40)
        sold = len(
            (
                await db.execute(
                    select(BookingSeat).where(BookingSeat.trip_id == t.id, BookingSeat.status == "CONFIRMED")
                )
            ).scalars().all()
        )
        total_seats_cap += cap
        total_seats_sold += sold
        booked_pct = (sold / max(1, cap)) * 100.0
        dep = t.departure_utc.replace(tzinfo=timezone.utc) if t.departure_utc.tzinfo is None else t.departure_utc
        hours_left = (dep - now).total_seconds() / 3600.0
        est_rev = sold * 50000
        est_cost = 600000
        risk = compute_trip_risk_score(booked_pct, hours_left, est_cost, est_rev)
        risk_trips.append(
            {
                "trip_id": str(t.id),
                "service_date": t.service_date.isoformat(),
                "departure_utc": t.departure_utc.isoformat(),
                "booked_pct": round(booked_pct, 1),
                **risk,
            }
        )

    occupancy_pct = round((total_seats_sold / max(1, total_seats_cap)) * 100.0, 1)

    return {
        "ticket_sales_poisha": ticket_sales_poisha,
        "parcel_sales_poisha": parcel_sales_poisha,
        "expenses_poisha": expenses_poisha,
        "net_pnl_poisha": ticket_sales_poisha + parcel_sales_poisha - expenses_poisha,
        "occupancy_pct": occupancy_pct,
        "delayed_trips_count": len(delays),
        "expiring_papers_count": expiring_docs + expiring_licences,
        "trip_risks": risk_trips,
    }
