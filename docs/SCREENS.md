# Screen List (Mobile-First 360px+ & Desktop)

All screens share the authenticated AppShell (collapsible sidebar on desktop, bottom/drawer nav on mobile, 44px+ touch targets, offline/online status badge, 10-min counter idle timer).

| # | Route | Screen | Primary Roles | Key Capabilities |
|---|---|---|---|---|
| 1 | `/login` | Staff Login | All | Email/phone + password, hairline isometric illustration, lockout feedback |
| 2 | `/dashboard` | Executive Dashboard | Super Admin, Ops Manager, Accounts, Dispatcher | Sales, occupancy, delays, expiring papers, P&L, rule-based trip risk score |
| 3 | `/master/terminals` | Terminals & Counters | Super Admin, Ops Manager | Terminals, counter areas, counters, route permits |
| 4 | `/master/routes` | Routes & Ordered Stops | Super Admin, Ops Manager | Route builder, ordered boarding/intermediate stops, distance/time |
| 5 | `/master/fares` | Fare Charts & Discounts | Super Admin, Ops Manager | Stop-pair/class fares, Eid date-range priority, BRTA non-AC cap, role discounts |
| 6 | `/fleet/bus-types` | Bus Types & Seat Layouts | Super Admin, Ops Manager | Layout JSON builder (2x2, 2x1, sleeper lower/upper) + preview |
| 7 | `/fleet/buses` | Physical Fleet & Papers | Super Admin, Ops Manager, Workshop | Registration, odometer, FIT/HOLD/BREAKDOWN, fitness/permit/tax/insurance expiry |
| 8 | `/fleet/crew` | Crew & Rest Roster | Crew Roster, Ops Manager | Drivers/supervisors/helpers, licence expiry, rest hours, leave, override log |
| 9 | `/schedules` | Schedules & Trip Gen | Central Dispatcher, Ops Manager | Timetable templates, rotation, daily trip generation, special/standby trips |
| 10 | `/dispatch` | Dispatch & Assignments | Central Dispatcher, Ops Manager | Assign bus & crew, compliance block alerts, rest override modal, risk view |
| 11 | `/booking` | Counter Ticketing (2D/3D) | Counter Manager, Booking Clerk | Trip cards, 2D keyboard map & lazy 3D bus interior, segment selector, hold/phone-hold, checkout |
| 12 | `/booking/ticket/:pnr` | Ticket Print & QR | Counter Manager, Booking Clerk | 80mm thermal print CSS, A4 PDF, Ed25519 QR, duplicate reprint logging |
| 13 | `/booking/manage` | Cancellations & Refunds | Counter Manager, Booking Clerk, Ops Manager | Cancel tiers, company cancel, merge/downgrade/3h delay refunds |
| 14 | `/counter/shift` | Counter Shift & Cash Close | Counter Manager, Booking Clerk | Opening cash, petty cash requests, expected vs actual, discrepancy tickets, manager lock |
| 15 | `/ops/lineman` | Lineman Departure Control | Lineman | Offline-capable queue, departure serial, bay assignment, actual arrival/departure, delays |
| 16 | `/ops/supervisor` | Supervisor & Waybill | Supervisor | Offline-capable manifest, boarding marks, QR/ticket check, digital waybill, trip expenses, defects |
| 17 | `/ops/checker` | Checker Verification | Checker | Offline-capable manifest, camera QR scan (Ed25519 offline verify), provisional flag, irregularity log |
| 18 | `/incidents` | Incidents, Swaps & Merges | Central Dispatcher, Ops Manager, Workshop | Defect reports, bus swap, trip merge, seat remapping, notifications |
| 19 | `/parcels` | Parcel & Cargo | Counter Manager, Booking Clerk, Supervisor | Booking, QR label, trip load, OTP delivery, parcel revenue report |
| 20 | `/complaints` | Passenger Complaints | Counter Manager, Ops Manager, Central Dispatcher | Category, assignee, 24h/7d SLA countdown, escalation |
| 21 | `/lost-and-found` | Lost & Found | Counter Manager, Supervisor, Ops Manager | Item entry with photo, storage location, claimant verification, handover |
| 22 | `/workshop` | Workshop, Parts & Tyres | Workshop Engineer | Job cards, km service reminders, parts stock, tyre life & cost/km, FIT/HOLD/BREAKDOWN |
| 23 | `/accounts` | Expenses, Payroll & Settlements | Accounts, Ops Manager | Trip expense approval, fuel km/L alert, crew allowances, salary, trip P&L, owner settlements |
| 24 | `/admin/users` | Users, Roles & Audit Log | Super Admin | User/counter assignment, role matrix, immutable audit log, system settings |
