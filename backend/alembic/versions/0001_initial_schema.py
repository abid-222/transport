"""Initial full schema with btree_gist exclusion constraint and RLS on all tables

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-30
"""
from typing import Sequence, Union
from alembic import op
from app.core.database import Base
import app.models  # noqa: F401

revision: str = "0001_initial_schema"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute("CREATE EXTENSION IF NOT EXISTS pgcrypto;")
        op.execute("CREATE EXTENSION IF NOT EXISTS btree_gist;")

    Base.metadata.create_all(bind=bind)

    if bind.dialect.name == "postgresql":
        op.execute(
            """
            ALTER TABLE booking_seats
            ADD CONSTRAINT excl_booking_seats_no_overlap
            EXCLUDE USING gist (
                trip_id WITH =,
                seat_id WITH =,
                segment WITH &&
            )
            WHERE (status IN ('HELD', 'PHONE_HOLD', 'CONFIRMED'));
            """
        )
        # Enable Row Level Security on every table in public schema with no anon/authenticated policies
        for table_name in Base.metadata.tables.keys():
            op.execute(f'ALTER TABLE "{table_name}" ENABLE ROW LEVEL SECURITY;')


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute("ALTER TABLE booking_seats DROP CONSTRAINT IF EXISTS excl_booking_seats_no_overlap;")
    Base.metadata.drop_all(bind=bind)
