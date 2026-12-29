# Architectural & Product Decisions

1. **Money Representation**: All monetary amounts are stored as 64-bit integers (`BIGINT`) in **poisha** (100 poisha = 1 BDT) to eliminate floating-point rounding errors.
2. **Timezones**: All database timestamps use `TIMESTAMPTZ` in UTC. Frontend formats all display times in `Asia/Dhaka` (`UTC+6`).
3. **i18n**: All UI strings are centralized in `frontend/src/i18n/en.ts` behind a `useTranslation()` / `t()` helper so Bangla (`bn.ts`) can be added without touching components.
4. **Astryx + Tailwind v4**: `@astryxdesign/core` and `@astryxdesign/theme-neutral` (pinned `0.7.36`) provide base components and design tokens. Tailwind CSS v4 is used strictly for layout grids, responsive breakpoints (360px+), and spacing utilities.
5. **Double-Booking Prevention**: PostgreSQL `btree_gist` exclusion constraint `EXCLUDE USING gist (trip_id WITH =, seat_id WITH =, segment WITH &&) WHERE (status IN ('HELD','PHONE_HOLD','CONFIRMED'))` enforces segment non-overlap at the DB layer, independent of Redis. Stale holds are expired in the same transaction before insert.
6. **Configurable Defaults**:
   - Seat hold TTL: 10 minutes (600s); phone hold auto-release: 30 minutes before departure (configurable).
   - Cancellation refund tiers: >24h = 90%, >12h..24h = 75%, 6h..12h = 50%, <6h / no-show = 0%, company cancel / merge = 100%, delay >3h = 100% refund or voucher.
   - Driver rest rule: minimum 8 hours rest between trips, max 10 hours driving; routes >= 250 km or >= 360 min require 2 drivers.
   - Compliance alert thresholds: 30, 15, and 7 days before expiry.
   - Complaint SLA: first response 24h, resolution 7 days.
   - Counter screen auto-logout: 10 minutes of inactivity.
7. **Local Environment Adaptation (Windows without Docker)**: Docker, local PostgreSQL, and local Redis are not installed on the build host. We provide complete `docker-compose.yml` for standard containerized execution, and configure our pytest suite so core business logic / API tests run locally via `aiosqlite` when `TEST_DATABASE_URL` is not Postgres, while Postgres-specific `btree_gist` concurrency tests are isolated in `tests/test_postgres_exclusion.py` and run whenever PostgreSQL is available.
