# Project Plan — Intercity Bus Transport Operations Web App

## Overview
A single responsive web application (360px mobile-first to desktop, no separate mobile or passenger apps) for a Bangladeshi intercity bus company. Covers daily operations, linemen, supervisors, checkers, counter ticketing, parcels, complaints, lost & found, workshop, compliance, accounts, and executive dashboard.

## Architecture
- **Frontend**: React 19, TypeScript, Vite, `@astryxdesign/core`, `@astryxdesign/theme-neutral`, Tailwind CSS v4 (layout/overrides), TanStack Query, React Router, Three.js (`@react-three/fiber`, `@react-three/drei`), `@lucasmarkes/hairline`, Workbox PWA.
- **Backend**: FastAPI, SQLAlchemy 2 (async), Alembic, Pydantic v2, JWT (15m access + 12h rotating httpOnly refresh cookie), Ed25519 QR signing, Redis (seat holds, rate limiting), WebSocket (live seat & trip updates).
- **Database & Storage**: PostgreSQL 16 (Supabase in prod, Docker Postgres locally) with `btree_gist` exclusion constraints for double-booking prevention and RLS enabled on all tables. S3-compatible storage (MinIO locally, Supabase Storage for prod uploads, Cloudflare R2 for prod backups).
- **Money & Time**: All monetary amounts stored as `BIGINT` in **poisha** (1 BDT = 100 poisha). All timestamps stored in **UTC**, displayed in **Asia/Dhaka** (`UTC+6`).
- **i18n**: All UI copy centralized in `frontend/src/i18n/en.ts` (typed dictionary) so Bangla (`bn.ts`) can be dropped in cleanly.

## 10-Phase Execution Plan
1. **Phase 1**: Monorepo scaffold, Docker Compose, `.env.example`, full Alembic schema (all 18 modules + `btree_gist` + RLS), JWT auth, RBAC, 10-min counter idle auto-logout, private S3 file upload service, design direction (`DESIGN.md`), Astryx + Tailwind setup.
2. **Phase 2**: Master data (terminals, counter areas, counters, routes, ordered stops, permits), Fares (stop-pair/class, date-range + Eid priority, BRTA max cap, role discount limits), Fleet (bus types/seat layouts, physical buses, status, owned/attached).
3. **Phase 3**: Schedules (timetable templates, rotation, daily trip generation, special/standby), Bus & Crew assignment (FIT & paper expiry blocks, licence & rest-hour blocks, 2-driver long-trip rule, Ops Manager override with reason & audit).
4. **Phase 4**: Segment-based booking, Redis + PostgreSQL `EXCLUDE USING gist` double-booking protection, 10-min holds & phone hold auto-release, 2D keyboard-accessible seat map, WebSocket live updates, 80mm thermal receipt print + A4 PDF + Ed25519 signed QR + reprint audit.
5. **Phase 5**: 3D bus interior & seat selection (Three.js + R3F + InstancedMesh, 2x2 / 2x1 / sleeper lower & upper decks, driver seat & door, <100 draw calls, DPR<=2, auto-fallback to 2D on WebGL loss or <24 fps for 3s, lazy-loaded).
6. **Phase 6**: Payment adapter interface + mocks (Cash, bKash, Nagad, Card, Shohoz, BdTickets) with idempotency, webhook verification & reconciliation tests; Cancellation & refund engine (24h/12h/6h tiers, 100% company cancel, merge/downgrade/3h-delay rules); Counter shift close & discrepancy tickets.
7. **Phase 7**: Lineman departure serial & bay control, Supervisor manifest/boarding/expenses/defects, Checker manifest verification & irregularity logs, Digital waybill per boarding point, Installable PWA with IndexedDB offline queue, idempotent sync & conflict UI.
8. **Phase 8**: Incidents (defect -> job card, bus swap, trip merge, seat remapping, notifications), Parcel/cargo (booking, QR label, trip load, OTP delivery, shift cash, reports), Complaints (category, assignee, 24h/7d SLA, escalation), Lost & Found (photo, storage, claimant verification, handover).
9. **Phase 9**: Workshop (km service reminders, parts inventory, tyre life & cost/km, FIT/HOLD/BREAKDOWN), Compliance alerts (30/15/7 days), Trip expenses (receipt photo, approval), Fuel km/L alert, Crew allowances & payroll, Trip P&L, Owner settlement (commission formula & fixed rent, carry-forward, immutable closed statements + next-cycle adjustments).
10. **Phase 10**: Executive dashboard (sales, occupancy, delays, expiring papers, P&L, rule-based trip risk score), Security audit, Demo seed data (10 routes, 10 bus types, buses, staff, trips), Backup/restore scripts & verification, Railway & Render deployment configs, `CHECKLIST.md`, `README.md`, `bus-transport-app.zip`.
