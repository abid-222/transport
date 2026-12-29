import hashlib
import hmac
import json
import uuid
import pytest
from app.api.v1.payments_refunds import calculate_refund_poisha
from app.core.config import get_settings


def test_refund_tiers_and_company_cancel_rules():
    assert calculate_refund_poisha(100000, 30.0, "PASSENGER_CANCEL") == (90000, 10000)
    assert calculate_refund_poisha(100000, 18.0, "PASSENGER_CANCEL") == (75000, 25000)
    assert calculate_refund_poisha(100000, 8.0, "PASSENGER_CANCEL") == (50000, 50000)
    assert calculate_refund_poisha(100000, 3.0, "PASSENGER_CANCEL") == (0, 100000)
    assert calculate_refund_poisha(100000, 1.0, "COMPANY_CANCEL") == (100000, 0)
    assert calculate_refund_poisha(100000, 1.0, "DELAY_3H") == (100000, 0)
    assert calculate_refund_poisha(100000, 5.0, "DOWNGRADE", downgrade_diff_poisha=30000) == (30000, 0)


@pytest.mark.asyncio
async def test_payment_idempotency_webhook_sig_and_shift_close(client, make_user):
    await make_user("ops_p6@deshline.bd", "01711000060", ["ops_manager"])
    ops_h = {
        "Authorization": f"Bearer {(await client.post('/api/v1/auth/login', json={'identifier': 'ops_p6@deshline.bd', 'password': 'Secret123!'})).json()['access_token']}"
    }
    t1 = (await client.post("/api/v1/master/terminals", headers=ops_h, json={"code": "DHK6", "name": "Dhaka", "city": "Dhaka"})).json()
    area = (await client.post("/api/v1/master/counter-areas", headers=ops_h, json={"terminal_id": t1["id"], "name": "Hall"})).json()
    ctr = (await client.post("/api/v1/master/counters", headers=ops_h, json={"counter_area_id": area["id"], "code": "C-06", "name": "C6"})).json()

    await make_user("mgr_p6@deshline.bd", "01711000061", ["counter_manager"], counter_id=uuid.UUID(ctr["id"]))
    mgr_h = {
        "Authorization": f"Bearer {(await client.post('/api/v1/auth/login', json={'identifier': 'mgr_p6@deshline.bd', 'password': 'Secret123!'})).json()['access_token']}"
    }

    # Webhook signature check + duplicate webhook + wrong amount
    body = json.dumps({"idempotency_key": "wh-1", "amount_poisha": 50000, "paid_poisha": 45000}).encode()
    bad_wh = await client.post("/api/v1/finance/payments/webhook/bkash", content=body, headers={"x-webhook-signature": "bad"})
    assert bad_wh.status_code == 401

    sig = hmac.new(get_settings().SECRET_KEY.encode(), body, hashlib.sha256).hexdigest()
    ok_wh = await client.post("/api/v1/finance/payments/webhook/bkash", content=body, headers={"x-webhook-signature": sig})
    assert ok_wh.status_code == 200
    assert ok_wh.json()["status"] == "RECONCILE_MISMATCH"

    dup_wh = await client.post("/api/v1/finance/payments/webhook/bkash", content=body, headers={"x-webhook-signature": sig})
    assert dup_wh.json()["status"] == "duplicate_ignored"

    # Shift open -> petty cash -> close with mismatch -> manager approve
    sh = (await client.post("/api/v1/finance/shifts/open", headers=mgr_h, json={"counter_id": ctr["id"], "opening_cash_poisha": 100000})).json()
    pc = (await client.post("/api/v1/finance/shifts/petty-cash", headers=mgr_h, json={"shift_id": sh["shift_id"], "amount_poisha": 20000, "purpose": "Tea"})).json()
    await client.post(f"/api/v1/finance/shifts/petty-cash/{pc['id']}/approve", headers=ops_h)

    closed = (await client.post(f"/api/v1/finance/shifts/{sh['shift_id']}/close", headers=mgr_h, json={"actual_cash_poisha": 75000, "explanation": "Short 50 BDT"})).json()
    assert closed["expected_cash_poisha"] == 80000
    assert closed["discrepancy_id"] is not None
    assert closed["status"] == "PENDING_APPROVAL"

    approved = (await client.post(f"/api/v1/finance/shifts/{sh['shift_id']}/approve-close", headers=ops_h)).json()
    assert approved["status"] == "CLOSED"
