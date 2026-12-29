import uuid
from datetime import date, datetime
from sqlalchemy import BigInteger, Boolean, Date, DateTime, ForeignKey, Integer, JSON, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import INT4RANGE, UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.types import TypeDecorator

from app.core.database import Base
from app.models.base import TimestampMixin, UUIDMixin


class SegmentRangeType(TypeDecorator):
    """Stores half-open [from_stop, to_stop) as PostgreSQL INT4RANGE, or '[a,b)' text in SQLite."""
    impl = String(32)
    cache_ok = True

    def load_dialect_impl(self, dialect):
        if dialect.name == "postgresql":
            return dialect.type_descriptor(INT4RANGE())
        return dialect.type_descriptor(String(32))

    def process_bind_param(self, value, dialect):
        if value is None:
            return None
        if isinstance(value, tuple):
            return f"[{value[0]},{value[1]})"
        return str(value)

    def process_result_value(self, value, dialect):
        if value is None:
            return None
        if isinstance(value, str):
            inner = value.strip("[]()")
            parts = inner.split(",")
            return (int(parts[0]), int(parts[1]))
        if hasattr(value, "lower") and hasattr(value, "upper"):
            return (int(value.lower), int(value.upper))
        return value


class ScheduleTemplate(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "schedule_templates"

    route_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("routes.id", ondelete="CASCADE"), nullable=False
    )
    bus_type_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("bus_types.id"), nullable=False
    )
    departure_time_local: Mapped[str] = mapped_column(String(8), nullable=False)  # HH:MM
    days_of_week_mask: Mapped[int] = mapped_column(Integer, nullable=False, default=127)  # bitmask 7 days
    rotation_group: Mapped[str | None] = mapped_column(String(40), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class Trip(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "trips"

    schedule_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("schedule_templates.id", ondelete="SET NULL"), nullable=True
    )
    route_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("routes.id"), nullable=False, index=True
    )
    bus_type_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("bus_types.id"), nullable=False
    )
    bus_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("buses.id", ondelete="SET NULL"), nullable=True, index=True
    )
    service_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    departure_utc: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    arrival_utc_est: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    trip_kind: Mapped[str] = mapped_column(String(20), nullable=False, default="REGULAR")  # REGULAR | SPECIAL | STANDBY
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="SCHEDULED")
    bay_no: Mapped[str | None] = mapped_column(String(20), nullable=True)
    serial_no: Mapped[int | None] = mapped_column(Integer, nullable=True)


class TripCrewAssignment(Base, UUIDMixin):
    __tablename__ = "trip_crew_assignments"
    __table_args__ = (UniqueConstraint("trip_id", "crew_id", name="uq_trip_crew"),)

    trip_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("trips.id", ondelete="CASCADE"), nullable=False
    )
    crew_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("crew_members.id", ondelete="CASCADE"), nullable=False
    )
    role_on_trip: Mapped[str] = mapped_column(String(20), nullable=False)  # DRIVER_1 | DRIVER_2 | SUPERVISOR | HELPER
    assigned_by: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    assigned_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class Booking(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "bookings"

    pnr_code: Mapped[str] = mapped_column(String(20), unique=True, nullable=False, index=True)
    trip_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("trips.id", ondelete="CASCADE"), nullable=False, index=True
    )
    counter_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("counters.id", ondelete="SET NULL"), nullable=True
    )
    booked_by: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    passenger_name: Mapped[str] = mapped_column(String(150), nullable=False)
    passenger_phone: Mapped[str] = mapped_column(String(30), nullable=False, index=True)
    from_stop_seq: Mapped[int] = mapped_column(Integer, nullable=False)
    to_stop_seq: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="HELD", index=True)
    subtotal_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False)
    discount_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    total_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False)
    discount_reason: Mapped[str | None] = mapped_column(String(200), nullable=True)
    is_promo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    hold_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    qr_signature: Mapped[str | None] = mapped_column(Text, nullable=True)
    reprint_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    idempotency_key: Mapped[str | None] = mapped_column(String(100), unique=True, nullable=True)


class BookingSeat(Base, UUIDMixin):
    __tablename__ = "booking_seats"

    booking_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("bookings.id", ondelete="CASCADE"), nullable=False, index=True
    )
    trip_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("trips.id", ondelete="CASCADE"), nullable=False, index=True
    )
    seat_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("bus_seats.id"), nullable=False
    )
    segment: Mapped[tuple[int, int]] = mapped_column(SegmentRangeType, nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="HELD")
    fare_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False)


class Payment(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "payments"

    booking_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("bookings.id", ondelete="SET NULL"), nullable=True
    )
    parcel_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("parcels.id", ondelete="SET NULL"), nullable=True
    )
    counter_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("counters.id", ondelete="SET NULL"), nullable=True
    )
    shift_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("counter_shifts.id", ondelete="SET NULL"), nullable=True
    )
    provider: Mapped[str] = mapped_column(String(30), nullable=False)  # CASH | BKASH | NAGAD | CARD | SHOHOZ | BDTICKETS
    amount_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="PENDING")
    external_ref: Mapped[str | None] = mapped_column(String(120), nullable=True, index=True)
    idempotency_key: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    raw_payload: Mapped[dict | None] = mapped_column(JSON, nullable=True)


class Refund(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "refunds"

    booking_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("bookings.id", ondelete="CASCADE"), nullable=False
    )
    amount_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False)
    retained_fee_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    reason_type: Mapped[str] = mapped_column(String(40), nullable=False)
    approved_by: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    refund_method: Mapped[str] = mapped_column(String(30), nullable=False, default="CASH")
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="COMPLETED")
    shift_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("counter_shifts.id", ondelete="SET NULL"), nullable=True
    )
