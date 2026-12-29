# Prompt Verification Checklist

| Requirement | Status | Proof (File / Test) |
|---|---|---|
| Single responsive web app (360px+ mobile-first, no horizontal scroll, 44px touch targets, cards on phone) | Done | `frontend/src/index.css`, `frontend/src/components/AppShell.tsx`, `frontend/src/components/ResponsiveList.tsx` |
| UI copy centralized in one file for Bangla | Done | `frontend/src/i18n/en.ts` |
| Docs (`PLAN.md`, `ERD.md`, `SCREENS.md`, `DECISIONS.md`, `PROGRESS.md`, `KNOWN_ISSUES.md`) | Done | `docs/` |
| Stack: React 19, TS, Vite, Tailwind, TanStack Query, Router, Three.js/R3F/drei, FastAPI, SQLAlchemy 2, Alembic | Done | `frontend/package.json`, `backend/pyproject.toml` |
| Design tools: Astryx (`0.7.36`), `DESIGN.md`, `@lucasmarkes/hairline` on login | Done | `DESIGN.md`, `frontend/src/pages/LoginPage.tsx` |
| 11 roles & server-side RBAC + counter scope | Done | `backend/app/models/auth.py`, `backend/app/api/deps.py`, `test_phase1_auth_storage.py` |
| Master data (terminals, counter areas, counters, routes, ordered stops, permits) | Done | `backend/app/api/v1/master.py`, `frontend/src/pages/Master*.tsx` |
| Fares (stop-pair/class, Eid priority, BRTA non-AC cap, role discount limits) | Done | `backend/app/api/v1/master.py`, `test_phase2_master_fleet.py` |
| Fleet (bus types separate from buses, FIT/HOLD/BREAKDOWN, owned/attached) | Done | `backend/app/api/v1/fleet.py`, `test_phase2_master_fleet.py` |
| Schedules & assignment (daily gen, special/standby, FIT/paper/licence/rest blocks, Ops Manager override, 2-driver long trip) | Done | `backend/app/api/v1/schedules.py`, `test_phase3_schedules_dispatch.py` |
| Segment booking + `btree_gist` exclusion constraint + stale hold expiry + WebSocket live updates | Done | `backend/alembic/versions/0001_initial_schema.py`, `backend/app/api/v1/bookings.py`, `backend/app/api/v1/ws.py`, `test_phase4_booking_qr.py`, `test_postgres_exclusion.py` |
| Ticket printing (80mm thermal CSS, A4 print, Ed25519 QR, duplicate reprint audit) | Done | `backend/app/core/qr_sign.py`, `frontend/src/pages/TicketPrintPage.tsx`, `test_phase4_booking_qr.py` |
| 3D bus interior & seat selection (InstancedMesh, DPR<=2, lazy-loaded, auto-fallback to 2D on WebGL loss or <24fps for 3s) | Done | `frontend/src/components/BusSeatScene3D.tsx`, `frontend/src/pages/BookingPage.tsx` |
| Payment adapters (Cash, bKash, Nagad, Card, Shohoz, BdTickets) + webhook sig + idempotency + mismatch | Mocked | `backend/app/services/payments.py`, `backend/app/api/v1/payments_refunds.py`, `test_phase6_payments_refunds_shifts.py` |
| Cancel/refund tiers (24h/12h/6h, 100% company/merge/3h-delay, downgrade diff) | Done | `backend/app/api/v1/payments_refunds.py`, `test_phase6_payments_refunds_shifts.py` |
| Counter shift close (`opening + cash_sales - cash_refunds - petty_cash`, discrepancy ticket, manager lock) | Done | `backend/app/api/v1/payments_refunds.py`, `frontend/src/pages/CounterShiftPage.tsx`, `test_phase6_payments_refunds_shifts.py` |
| Field ops (lineman, supervisor, checker, waybill, PWA offline queue + conflict surfacing) | Done | `backend/app/api/v1/field_ops.py`, `frontend/src/lib/offlineQueue.ts`, `frontend/src/pages/{Lineman,Supervisor,Checker}Page.tsx`, `test_phase7_field_ops.py` |
| Incidents, bus swap, trip merge, seat remapping, SMS notifications | Mocked (SMS) | `backend/app/api/v1/incidents_support.py`, `frontend/src/pages/IncidentsPage.tsx` |
| Parcel/cargo (QR, OTP delivery, shift cash), Complaints (24h/7d SLA, escalation), Lost & Found | Done | `backend/app/api/v1/incidents_support.py`, `test_phase8_incidents_parcels_support.py` |
| Workshop (job cards, parts, tyre cost/km), Compliance alerts (30/15/7d), Expenses, Payroll, Owner settlement (immutable closed statements) | Done | `backend/app/api/v1/workshop_accounts.py`, `test_phase9_workshop_settlement.py` |
| Executive dashboard + rule-based risk score + Demo seed (10 routes, 10 bus types) | Done | `backend/app/api/v1/dashboard.py`, `backend/app/seed.py`, `test_phase10_dashboard_seed.py` |
| Security (15m JWT, 12h rotating cookie, lockout, rate limit, 10m counter idle logout, private S3 5MB magic-byte check, RLS) | Done | `backend/app/api/v1/auth.py`, `backend/app/core/storage.py`, `frontend/src/lib/auth.tsx` |
| Deployment (Docker Compose, Railway, Render, backup/restore scripts, `.env.example`) | Done (Docker not run locally — see `KNOWN_ISSUES.md`) | `docker-compose.yml`, `railway.json`, `render.yaml`, `scripts/backup.sh`, `scripts/restore_test.sh`, `.env.example` |
