import uuid
from datetime import date, datetime
from sqlalchemy import BigInteger, Date, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.base import TimestampMixin, UUIDMixin


class CounterShift(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "counter_shifts"

    counter_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("counters.id"), nullable=False, index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    opened_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    opening_cash_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    expected_cash_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    actual_cash_poisha: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="OPEN")  # OPEN | PENDING_APPROVAL | CLOSED


class PettyCashRequest(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "petty_cash_requests"

    shift_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("counter_shifts.id", ondelete="CASCADE"), nullable=False
    )
    counter_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("counters.id"), nullable=False
    )
    amount_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False)
    purpose: Mapped[str] = mapped_column(String(200), nullable=False)
    receipt_file_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("uploaded_files.id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="PENDING")
    approved_by: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class ShiftDiscrepancy(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "shift_discrepancies"

    shift_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("counter_shifts.id", ondelete="CASCADE"), nullable=False
    )
    expected_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False)
    actual_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False)
    diff_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False)
    explanation: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="OPEN")
    resolved_by: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class WorkshopJobCard(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "workshop_job_cards"

    bus_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("buses.id", ondelete="CASCADE"), nullable=False
    )
    incident_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("incidents.id", ondelete="SET NULL"), nullable=True
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="OPEN")
    mechanic_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    odometer_km: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class WorkshopPart(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "workshop_parts"

    sku: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    unit: Mapped[str] = mapped_column(String(30), nullable=False, default="pcs")
    stock_qty: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    min_stock_qty: Mapped[int] = mapped_column(Integer, nullable=False, default=2)
    unit_cost_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)


class PartStockMovement(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "part_stock_movements"

    part_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("workshop_parts.id", ondelete="CASCADE"), nullable=False
    )
    job_card_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("workshop_job_cards.id", ondelete="SET NULL"), nullable=True
    )
    qty_delta: Mapped[int] = mapped_column(Integer, nullable=False)
    reason: Mapped[str] = mapped_column(String(200), nullable=False)
    actor_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class Tyre(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "tyres"

    serial_no: Mapped[str] = mapped_column(String(60), unique=True, nullable=False)
    bus_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("buses.id", ondelete="SET NULL"), nullable=True
    )
    position: Mapped[str | None] = mapped_column(String(30), nullable=True)
    brand: Mapped[str] = mapped_column(String(80), nullable=False)
    purchase_cost_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False)
    installed_km: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    removed_km: Mapped[int | None] = mapped_column(Integer, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="IN_STOCK")


class TripExpense(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "trip_expenses"

    trip_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("trips.id", ondelete="CASCADE"), nullable=False
    )
    category: Mapped[str] = mapped_column(String(30), nullable=False)  # FUEL | TOLL | FOOD | REPAIR | OTHER
    amount_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False)
    litres: Mapped[float | None] = mapped_column(Float, nullable=True)
    odometer_km: Mapped[int | None] = mapped_column(Integer, nullable=True)
    receipt_file_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("uploaded_files.id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="PENDING")
    submitted_by: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    approved_by: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class CrewAllowance(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "crew_allowances"

    trip_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("trips.id", ondelete="CASCADE"), nullable=False
    )
    crew_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("crew_members.id", ondelete="CASCADE"), nullable=False
    )
    amount_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="PENDING")


class PayrollRun(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "payroll_runs"

    period_month: Mapped[str] = mapped_column(String(7), unique=True, nullable=False)  # YYYY-MM
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="DRAFT")
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class PayrollItem(Base, UUIDMixin):
    __tablename__ = "payroll_items"

    payroll_run_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("payroll_runs.id", ondelete="CASCADE"), nullable=False
    )
    crew_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("crew_members.id"), nullable=False
    )
    base_salary_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False)
    allowance_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    deduction_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    net_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False)


class OwnerSettlement(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "owner_settlements"

    owner_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("owners.id"), nullable=False
    )
    period_start: Mapped[date] = mapped_column(Date, nullable=False)
    period_end: Mapped[date] = mapped_column(Date, nullable=False)
    ticket_sales_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    parcel_sales_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    refunds_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    commission_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    trip_expenses_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    carry_forward_in_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    net_payable_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="DRAFT")  # DRAFT | CLOSED
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    closed_by: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class OwnerSettlementAdjustment(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "owner_settlement_adjustments"

    settlement_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("owner_settlements.id", ondelete="CASCADE"), nullable=False
    )
    refund_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("refunds.id", ondelete="SET NULL"), nullable=True
    )
    amount_poisha: Mapped[int] = mapped_column(BigInteger, nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
