# DeshLine — Intercity Bus Transport Operations Web App

Responsive staff-only operations platform (360px mobile-first to desktop) for a Bangladeshi intercity bus company. Covers counter ticketing (2D + lazy 3D bus interior), segment-based inventory, Ed25519 QR tickets, dispatch & compliance blocks, lineman/supervisor/checker offline-capable PWA, incidents, parcels, complaints, lost & found, workshop, payroll, owner settlements, and executive dashboard.

## Tech Stack
- **Frontend**: React 19, TypeScript, Vite, `@astryxdesign/core` (`0.7.36`), `@astryxdesign/theme-neutral`, Tailwind CSS v4, TanStack Query, React Router, Three.js (`@react-three/fiber`, `@react-three/drei`), `@lucasmarkes/hairline`, `vite-plugin-pwa`.
- **Backend**: FastAPI, SQLAlchemy 2 (async), Alembic, Pydantic v2, PyJWT, Argon2, Ed25519 (`cryptography`), Redis, WebSockets.
- **Database & Storage**: PostgreSQL 16 (`btree_gist` exclusion constraint + RLS on all tables), MinIO (local S3) / Supabase Storage (prod uploads) / Cloudflare R2 (prod backups).

## Quick Start (Docker Compose)
1. Copy `.env.example` to `.env` and adjust secrets if needed.
2. Start all services:
   ```bash
   docker compose up --build
   ```
3. Seed demo data (10 routes, 10 bus types, sample buses, 11 role accounts, trips):
   ```bash
   docker compose exec backend python -m app.seed
   ```
4. Open `http://localhost:5173`.

## Demo Logins (Password: `DemoPass123!`)
| Role | Email | Phone |
|---|---|---|
| Super Admin | `super_admin@demo.deshline.bd` | `01799000000` |
| Operations Manager | `ops_manager@demo.deshline.bd` | `01799000001` |
| Central Dispatcher | `central_dispatcher@demo.deshline.bd` | `01799000002` |
| Crew Roster | `crew_roster@demo.deshline.bd` | `01799000003` |
| Counter Manager | `counter_manager@demo.deshline.bd` | `01799000004` |
| Booking Clerk | `booking_clerk@demo.deshline.bd` | `01799000005` |
| Lineman | `lineman@demo.deshline.bd` | `01799000006` |
| Supervisor | `supervisor@demo.deshline.bd` | `01799000007` |
| Checker | `checker@demo.deshline.bd` | `01799000008` |
| Workshop Engineer | `workshop_engineer@demo.deshline.bd` | `01799000009` |
| Accounts | `accounts@demo.deshline.bd` | `01799000010` |

## Running Tests Locally
- **Backend**:
  ```bash
  backend/.venv/Scripts/pytest backend/tests -v
  ```
  (Set `TEST_POSTGRES_URL=postgresql+asyncpg://...` to also run `test_postgres_exclusion.py` against live PostgreSQL.)
- **Frontend**:
  ```bash
  cd frontend && npm run build
  ```

## Deployment
See [docs/DEPLOY.md](docs/DEPLOY.md) for Railway (default) and Render instructions, Supabase Session Pooler setup, and Cloudflare R2 daily backup/restore scripts (`scripts/backup.sh`, `scripts/restore_test.sh`).
