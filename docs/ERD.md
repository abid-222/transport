# Entity Relationship Diagram (ERD)

All tables live in the `public` schema with Row Level Security (RLS) enabled and **zero** `anon`/`authenticated` policies (FastAPI connects via service/backend role only).
All PKs are `UUID` (default `gen_random_uuid()`), timestamps are `TIMESTAMPTZ` (UTC), and money columns are `BIGINT` in **poisha**.

## 1. Auth, RBAC & Audit
- `users` (id, email, phone, full_name, password_hash, is_active, counter_id FK, failed_attempts, locked_until, created_at)
- `roles` (id, code, name) — 11 roles: `super_admin`, `ops_manager`, `central_dispatcher`, `crew_roster`, `counter_manager`, `booking_clerk`, `lineman`, `supervisor`, `checker`, `workshop_engineer`, `accounts`
- `user_roles` (user_id FK, role_id FK)
- `refresh_tokens` (id, user_id FK, token_hash, expires_at, revoked_at, replaced_by)
- `audit_logs` (id, actor_id FK, action, entity_type, entity_id, reason, before_json, after_json, ip_address, created_at)
- `system_settings` (key PK, value_json, updated_by FK, updated_at)
- `uploaded_files` (id, storage_key, original_name, mime_type, size_bytes, uploaded_by FK, created_at)

## 2. Master Data & Fares
- `terminals` (id, code, name, city, address, latitude, longitude, is_active)
- `counter_areas` (id, terminal_id FK, name)
- `counters` (id, counter_area_id FK, code, name, is_active)
- `routes` (id, code, name, origin_terminal_id FK, destination_terminal_id FK, distance_km, estimated_duration_min, is_long_trip, is_active)
- `route_stops` (id, route_id FK, terminal_id FK, sequence_no, stop_type ['BOARDING','INTERMEDIATE','BOTH'], offset_minutes, distance_from_origin_km)
- `route_permits` (id, route_id FK, permit_number, issuing_authority, valid_from, valid_to, document_file_id FK)
- `fare_charts` (id, name, effective_from, effective_to, priority, is_eid_special, max_non_ac_rate_per_km_poisha, is_active)
- `fare_rules` (id, fare_chart_id FK, route_id FK, from_stop_seq, to_stop_seq, bus_class ['NON_AC','AC','SLEEPER'], fare_poisha)
- `discount_policies` (id, role_code, max_percent, max_amount_poisha, requires_approval)

## 3. Fleet & Crew
- `bus_types` (id, code, name, bus_class, layout_type ['2x2','2x1','SLEEPER'], total_seats, has_upper_deck, layout_json)
- `bus_seats` (id, bus_type_id FK, seat_label, deck ['LOWER','UPPER'], row_no, col_no, seat_type ['REGULAR','SLEEPER','LADIES'])
- `owners` (id, name, phone, settlement_model ['COMMISSION','FIXED_RENT'], commission_rate_bps, fixed_rent_poisha, is_company_owned)
- `buses` (id, registration_no, bus_type_id FK, owner_id FK, odometer_km, status ['FIT','HOLD','BREAKDOWN'], is_attached, last_service_km, next_service_km)
- `bus_documents` (id, bus_id FK, doc_type ['FITNESS','ROUTE_PERMIT','TAX_TOKEN','INSURANCE'], doc_number, valid_from, valid_to, file_id FK)
- `crew_members` (id, user_id FK nullable, full_name, phone, crew_role ['DRIVER','SUPERVISOR','HELPER'], licence_no, licence_valid_to, rest_until, is_active)
- `crew_leaves` (id, crew_id FK, leave_from, leave_to, reason, approved_by FK)
- `crew_rest_overrides` (id, crew_id FK, trip_id FK, overridden_by FK, reason, created_at)

## 4. Schedules & Trips
- `schedule_templates` (id, route_id FK, bus_type_id FK, departure_time_local, days_of_week_mask, rotation_group, is_active)
- `trips` (id, schedule_id FK nullable, route_id FK, bus_type_id FK, bus_id FK nullable, service_date, departure_utc, arrival_utc_est, trip_kind ['REGULAR','SPECIAL','STANDBY'], status ['SCHEDULED','BOARDING','DEPARTED','IN_TRANSIT','ARRIVED','CANCELLED','MERGED'], bay_no, serial_no)
- `trip_crew_assignments` (id, trip_id FK, crew_id FK, role_on_trip ['DRIVER_1','DRIVER_2','SUPERVISOR','HELPER'], assigned_by FK, assigned_at)

## 5. Booking, Holds, Payments & Refunds
- `bookings` (id, pnr_code, trip_id FK, counter_id FK, booked_by FK, passenger_name, passenger_phone, from_stop_seq, to_stop_seq, status ['HELD','PHONE_HOLD','CONFIRMED','CANCELLED','REFUNDED','EXPIRED'], subtotal_poisha, discount_poisha, total_poisha, discount_reason, hold_expires_at, qr_signature, reprint_count, idempotency_key, created_at)
- `booking_seats` (id, booking_id FK, trip_id FK, seat_id FK, segment int4range, status ['HELD','PHONE_HOLD','CONFIRMED','CANCELLED','RELEASED'], fare_poisha)
  - **Constraint**: `EXCLUDE USING gist (trip_id WITH =, seat_id WITH =, segment WITH &&) WHERE (status IN ('HELD','PHONE_HOLD','CONFIRMED'))`
- `payments` (id, booking_id FK nullable, parcel_id FK nullable, counter_id FK, shift_id FK nullable, provider ['CASH','BKASH','NAGAD','CARD','SHOHOZ','BDTICKETS'], amount_poisha, status ['PENDING','SUCCEEDED','FAILED','RECONCILE_MISMATCH'], external_ref, idempotency_key, raw_payload, created_at)
- `refunds` (id, booking_id FK, amount_poisha, retained_fee_poisha, reason_type ['PASSENGER_CANCEL','COMPANY_CANCEL','MERGE','DOWNGRADE','DELAY_3H'], approved_by FK, refund_method, status, created_at)

## 6. Counter Shifts
- `counter_shifts` (id, counter_id FK, user_id FK, opened_at, closed_at, opening_cash_poisha, expected_cash_poisha, actual_cash_poisha, status ['OPEN','PENDING_APPROVAL','CLOSED'])
- `petty_cash_requests` (id, shift_id FK, counter_id FK, amount_poisha, purpose, receipt_file_id FK, status ['PENDING','APPROVED','REJECTED'], approved_by FK)
- `shift_discrepancies` (id, shift_id FK, expected_poisha, actual_poisha, diff_poisha, explanation, status ['OPEN','RESOLVED'], resolved_by FK)

## 7. Field Ops, Waybill, Incidents
- `departure_serials` (id, trip_id FK, terminal_id FK, serial_no, bay_no, actual_arrival_utc, actual_departure_utc, delay_minutes, recorded_by FK, idempotency_key)
- `waybills` (id, trip_id FK, stop_seq, passenger_count, cash_collected_poisha, generated_by FK, generated_at)
- `boarding_marks` (id, booking_id FK, trip_id FK, stop_seq, boarded, boarded_at, marked_by FK, idempotency_key)
- `checker_logs` (id, trip_id FK, stop_seq, checker_id FK, tickets_checked, irregularities_found, notes, photo_file_id FK, idempotency_key, created_at)
- `incidents` (id, trip_id FK, reported_by FK, incident_type ['DEFECT','BREAKDOWN','ACCIDENT','DELAY'], severity, description, photo_file_id FK, status ['OPEN','IN_PROGRESS','RESOLVED'], created_at)
- `bus_swaps` (id, trip_id FK, old_bus_id FK, new_bus_id FK, reason, approved_by FK, created_at)
- `trip_merges` (id, source_trip_id FK, target_trip_id FK, reason, approved_by FK, created_at)
- `seat_remappings` (id, booking_id FK, old_seat_id FK, new_seat_id FK, reason, created_at)
- `notifications` (id, recipient_phone, channel ['SMS','IN_APP'], template, payload_json, status, external_ref, created_at)

## 8. Parcel, Complaints & Lost and Found
- `parcels` (id, tracking_code, trip_id FK nullable, counter_id FK, shift_id FK nullable, sender_name, sender_phone, receiver_name, receiver_phone, weight_kg, item_type, charge_poisha, status ['BOOKED','LOADED','ARRIVED','DELIVERED','RETURNED'], delivery_otp_hash, qr_signature, created_by FK, created_at)
- `parcel_events` (id, parcel_id FK, status, notes, actor_id FK, created_at)
- `complaints` (id, ticket_no, trip_id FK nullable, category, passenger_name, passenger_phone, description, assignee_id FK nullable, status ['OPEN','IN_PROGRESS','ESCALATED','RESOLVED','CLOSED'], first_response_due_at, resolution_due_at, first_responded_at, resolved_at, created_at)
- `lost_and_found_items` (id, trip_id FK nullable, seat_label, item_description, photo_file_id FK nullable, storage_location, status ['STORED','CLAIMED','DISPOSED'], claimant_name, claimant_phone, claimant_id_no, handed_over_by FK, handed_over_at, created_at)

## 9. Workshop, Expenses, Payroll & Owner Settlement
- `workshop_job_cards` (id, bus_id FK, incident_id FK nullable, title, status ['OPEN','IN_PROGRESS','COMPLETED'], mechanic_id FK, odometer_km, notes, opened_at, closed_at)
- `workshop_parts` (id, sku, name, unit, stock_qty, min_stock_qty, unit_cost_poisha)
- `part_stock_movements` (id, part_id FK, job_card_id FK nullable, qty_delta, reason, actor_id FK, created_at)
- `tyres` (id, serial_no, bus_id FK nullable, position, brand, purchase_cost_poisha, installed_km, removed_km, status ['IN_STOCK','MOUNTED','RETREAD','SCRAPPED'])
- `trip_expenses` (id, trip_id FK, category ['FUEL','TOLL','FOOD','REPAIR','OTHER'], amount_poisha, litres, odometer_km, receipt_file_id FK, status ['PENDING','APPROVED','REJECTED'], submitted_by FK, approved_by FK, created_at)
- `crew_allowances` (id, trip_id FK, crew_id FK, amount_poisha, status ['PENDING','APPROVED','PAID'])
- `payroll_runs` (id, period_month, status ['DRAFT','APPROVED','PAID'], created_by FK, created_at)
- `payroll_items` (id, payroll_run_id FK, crew_id FK, base_salary_poisha, allowance_poisha, deduction_poisha, net_poisha)
- `owner_settlements` (id, owner_id FK, period_start, period_end, ticket_sales_poisha, parcel_sales_poisha, refunds_poisha, commission_poisha, trip_expenses_poisha, carry_forward_in_poisha, net_payable_poisha, status ['DRAFT','CLOSED'], closed_at, closed_by FK)
- `owner_settlement_adjustments` (id, settlement_id FK, refund_id FK nullable, amount_poisha, reason, created_at)
