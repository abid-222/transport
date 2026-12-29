import uuid
from datetime import date, datetime
from sqlalchemy import BigInteger, Boolean, Date, DateTime, ForeignKey, Integer, JSON, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import TimestampMixin, UUIDMixin


class BusType(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "bus_types"

    code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    bus_class: Mapped[str] = mapped_column(String(20), nullable=False)  # NON_AC | AC | SLEEPER
    layout_type: Mapped[str] = mapped_column(String(20), nullable=False)  # 2x2 | 2x1 | SLEEPER
    total_seats: Mapped[int] = mapped_column(Integer, nullable=False)
    has_upper_deck: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    layout_json: Mapped[dict] = mapped_column(JSON, nullable=False)

    seats: Mapped[list["BusSeat"]] = relationship("BusSeat", back_populates="bus_type", cascade="all, delete-orphan")


class BusSeat(Base, UUIDMixin):
    __tablename__ = "bus_seats"
    __table_args__ = (UniqueConstraint("bus_type_id", "seat_label", name="uq_bus_type_seat_label"),)

    bus_type_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("bus_types.id", ondelete="CASCADE"), nullable=False
    )
    seat_label: Mapped[str] = mapped_column(String(16), nullable=False)
    deck: Mapped[str] = mapped_column(String(10), nullable=False, default="LOWER")  # LOWER | UPPER
    row_no: Mapped[int] = mapped_column(Integer, nullable=False)
    col_no: Mapped[int] = mapped_column(Integer, nullable=False)
    seat_type: Mapped[str] = mapped_column(String(20), nullable=False, default="REGULAR")

    bus_type: Mapped[BusType] = relationship("BusType", back_populates="seats")


class Owner(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "owners"

    name: Mapped[str] = mapped_column(String(150), nullable=False)
    phone: Mapped[str] = mapped_column(String(30), nullable=False)
    settlement_model: Mapped[str] = mapped_column(String(20), nullable=False, default="COMMISSION")  # COMMISSION | FIXED_RENT
    commission_rate_bps: Mapped[int] = mapped_column(Integer, nullable=False, default=1500)  # 15.00%
    fixed_rent_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    is_company_owned: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class Bus(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "buses"

    registration_no: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    bus_type_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("bus_types.id"), nullable=False
    )
    owner_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("owners.id"), nullable=False
    )
    odometer_km: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="FIT")  # FIT | HOLD | BREAKDOWN
    is_attached: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    last_service_km: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    next_service_km: Mapped[int] = mapped_column(Integer, nullable=False, default=10000)


class BusDocument(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "bus_documents"

    bus_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("buses.id", ondelete="CASCADE"), nullable=False
    )
    doc_type: Mapped[str] = mapped_column(String(30), nullable=False)  # FITNESS | ROUTE_PERMIT | TAX_TOKEN | INSURANCE
    doc_number: Mapped[str] = mapped_column(String(80), nullable=False)
    valid_from: Mapped[date] = mapped_column(Date, nullable=False)
    valid_to: Mapped[date] = mapped_column(Date, nullable=False)
    file_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("uploaded_files.id", ondelete="SET NULL"), nullable=True
    )


class CrewMember(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "crew_members"

    user_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    full_name: Mapped[str] = mapped_column(String(150), nullable=False)
    phone: Mapped[str] = mapped_column(String(30), unique=True, nullable=False)
    crew_role: Mapped[str] = mapped_column(String(20), nullable=False)  # DRIVER | SUPERVISOR | HELPER
    licence_no: Mapped[str | None] = mapped_column(String(80), nullable=True)
    licence_valid_to: Mapped[date | None] = mapped_column(Date, nullable=True)
    rest_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    base_salary_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class CrewLeave(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "crew_leaves"

    crew_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("crew_members.id", ondelete="CASCADE"), nullable=False
    )
    leave_from: Mapped[date] = mapped_column(Date, nullable=False)
    leave_to: Mapped[date] = mapped_column(Date, nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    approved_by: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class CrewRestOverride(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "crew_rest_overrides"

    crew_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("crew_members.id", ondelete="CASCADE"), nullable=False
    )
    trip_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("trips.id", ondelete="CASCADE"), nullable=False
    )
    overridden_by: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    reason: Mapped[str] = mapped_column(Text, nullable=False)
