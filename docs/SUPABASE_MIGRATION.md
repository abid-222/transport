# Full Supabase Setup Guide (PostgreSQL + Private Storage)

Ei project-ta already Supabase-ready architecture-e banano hoyeche:
- **Frontend never talks to Supabase directly** (zero Supabase keys in browser).
- **FastAPI handles JWT auth & 11-role RBAC** on the server.
- **Every table has Row Level Security (RLS) enabled** with zero `anon`/`authenticated` policies, so Supabase's public Data API cannot read anything.

## Step 1: Supabase Project & Session Pooler (Port 5432)
1. Supabase Dashboard -> **Connect** -> **Session Pooler** (IPv4-compatible, port `5432`).
2. Copy the connection string and put it in `backend/.env` (or Railway/Render env vars):
   ```env
   DATABASE_URL=postgresql+asyncpg://postgres.<PROJECT_REF>:<DB_PASSWORD>@aws-0-<REGION>.pooler.supabase.com:5432/postgres
   DATABASE_SYNC_URL=postgresql+psycopg2://postgres.<PROJECT_REF>:<DB_PASSWORD>@aws-0-<REGION>.pooler.supabase.com:5432/postgres?sslmode=require
   ```
   *(Note: `backend/app/core/database.py` automatically enables `ssl="require"` for `supabase.co` / `supabase.com` hosts.)*

## Step 2: Run Alembic Migration & Seed Demo Data
```bash
cd backend
.venv\Scripts\activate   # (or source .venv/bin/activate on Linux/Mac)
alembic upgrade head
python -m app.seed
```
Eta automatic:
- `pgcrypto` + `btree_gist` extension enable korbe
- `excl_booking_seats_no_overlap` exclusion constraint create korbe
- Sob 40+ table-e `ENABLE ROW LEVEL SECURITY` chalabe
- 10 routes, 10 bus types, sample buses, trips, ar 11 role-er demo login seed korbe

## Step 3: Private Supabase Storage Bucket (S3-Compatible)
1. Supabase Dashboard -> **Storage** -> **New bucket** -> Name: `bus-ops-uploads`, **Public bucket: OFF (Private)**.
2. Supabase Dashboard -> **Project Settings** -> **Storage** -> **S3 Access Keys** -> **New access key**.
3. Set in `.env`:
   ```env
   S3_ENDPOINT_URL=https://<PROJECT_REF>.supabase.co/storage/v1/s3
   S3_ACCESS_KEY=<S3_ACCESS_KEY_ID>
   S3_SECRET_KEY=<S3_SECRET_ACCESS_KEY>
   S3_BUCKET=bus-ops-uploads
   S3_REGION=ap-southeast-1
   S3_FORCE_PATH_STYLE=true
   S3_AUTO_CREATE_BUCKET=false
   ```

## Step 4: Verify Live Supabase `btree_gist` Constraint
```bash
set TEST_POSTGRES_URL=postgresql+asyncpg://postgres.<PROJECT_REF>:<DB_PASSWORD>@aws-0-<REGION>.pooler.supabase.com:5432/postgres
pytest backend/tests/test_postgres_exclusion.py -v
```

## Important Free-Tier Warning
- Supabase Free plan: **500 MB** database, **7 days inactivity-te pause hoye jay**, ar automatic backup nei.
- Real company operations-er age **Supabase Pro (\$25/mo)**-e upgrade korun ebong `scripts/backup.sh` diye daily `pg_dump` **Cloudflare R2**-te rakhun.
