import uuid
from datetime import date
from sqlalchemy import BigInteger, Boolean, Date, Float, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import TimestampMixin, UUIDMixin


class Terminal(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "terminals"

    code: Mapped[str] = mapped_column(String(30), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    city: Mapped[str] = mapped_column(String(100), nullable=False)
    address: Mapped[str | None] = mapped_column(String(300), nullable=True)
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class CounterArea(Base, UUIDMixin):
    __tablename__ = "counter_areas"

    terminal_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("terminals.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)


class Counter(Base, UUIDMixin):
    __tablename__ = "counters"

    counter_area_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("counter_areas.id", ondelete="CASCADE"), nullable=False
    )
    code: Mapped[str] = mapped_column(String(30), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class Route(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "routes"

    code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(180), nullable=False)
    origin_terminal_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("terminals.id"), nullable=False
    )
    destination_terminal_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("terminals.id"), nullable=False
    )
    distance_km: Mapped[float] = mapped_column(Float, nullable=False)
    estimated_duration_min: Mapped[int] = mapped_column(Integer, nullable=False)
    is_long_trip: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    stops: Mapped[list["RouteStop"]] = relationship(
        "RouteStop", back_populates="route", order_by="RouteStop.sequence_no", cascade="all, delete-orphan"
    )


class RouteStop(Base, UUIDMixin):
    __tablename__ = "route_stops"
    __table_args__ = (UniqueConstraint("route_id", "sequence_no", name="uq_route_stop_seq"),)

    route_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("routes.id", ondelete="CASCADE"), nullable=False
    )
    terminal_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("terminals.id"), nullable=False
    )
    sequence_no: Mapped[int] = mapped_column(Integer, nullable=False)
    stop_type: Mapped[str] = mapped_column(String(20), nullable=False, default="BOTH")  # BOARDING | INTERMEDIATE | BOTH
    offset_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    distance_from_origin_km: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)

    route: Mapped[Route] = relationship("Route", back_populates="stops")


class RoutePermit(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "route_permits"

    route_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("routes.id", ondelete="CASCADE"), nullable=False
    )
    permit_number: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    issuing_authority: Mapped[str] = mapped_column(String(120), nullable=False, default="BRTA")
    valid_from: Mapped[date] = mapped_column(Date, nullable=False)
    valid_to: Mapped[date] = mapped_column(Date, nullable=False)
    document_file_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("uploaded_files.id", ondelete="SET NULL"), nullable=True
    )


class FareChart(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "fare_charts"

    name: Mapped[str] = mapped_column(String(150), nullable=False)
    effective_from: Mapped[date] = mapped_column(Date, nullable=False)
    effective_to: Mapped[date] = mapped_column(Date, nullable=False)
    priority: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    is_eid_special: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    max_non_ac_rate_per_km_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False, default=220)  # 2.20 BDT/km
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class FareRule(Base, UUIDMixin):
    __tablename__ = "fare_rules"
    __table_args__ = (
        UniqueConstraint("fare_chart_id", "route_id", "from_stop_seq", "to_stop_seq", "bus_class", name="uq_fare_rule"),
    )

    fare_chart_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("fare_charts.id", ondelete="CASCADE"), nullable=False
    )
    route_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("routes.id", ondelete="CASCADE"), nullable=False
    )
    from_stop_seq: Mapped[int] = mapped_column(Integer, nullable=False)
    to_stop_seq: Mapped[int] = mapped_column(Integer, nullable=False)
    bus_class: Mapped[str] = mapped_column(String(20), nullable=False)  # NON_AC | AC | SLEEPER
    fare_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False)


class DiscountPolicy(Base, UUIDMixin):
    __tablename__ = "discount_policies"

    role_code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    max_percent: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    max_amount_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    requires_approval: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
