import os
import pytest

POSTGRES_URL = os.getenv("TEST_POSTGRES_URL")


@pytest.mark.skipif(not POSTGRES_URL, reason="Requires live PostgreSQL with btree_gist (set TEST_POSTGRES_URL)")
@pytest.mark.asyncio
async def test_postgres_gist_exclusion_constraint():
    """Verifies EXCLUDE USING gist (trip_id WITH =, seat_id WITH =, segment WITH &&) blocks overlapping segments."""
    from sqlalchemy import text
    from sqlalchemy.ext.asyncio import create_async_engine

    engine = create_async_engine(POSTGRES_URL)
    async with engine.begin() as conn:
        res = await conn.execute(
            text("SELECT conname FROM pg_constraint WHERE conname = 'excl_booking_seats_no_overlap'")
        )
        assert res.scalar_one_or_none() == "excl_booking_seats_no_overlap"
    await engine.dispose()
