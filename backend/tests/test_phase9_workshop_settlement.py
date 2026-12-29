import pytest
from app.api.v1.workshop_accounts import compute_owner_commission_payable


def test_owner_commission_formula_and_carry_forward():
    # ticket 100,000 + parcel 20,000 - refunds 10,000 = 110,000
    # 15% commission (1500 bps) = 16,500 -> owner share = 93,500
    # minus trip_expenses 13,500 = 80,000
    comm, payable = compute_owner_commission_payable(100000, 20000, 10000, 1500, 13500, 0)
    assert comm == 16500
    assert payable == 80000

    # Negative result carries forward
    _, neg = compute_owner_commission_payable(10000, 0, 0, 1500, 20000, 0)
    assert neg == -11500


@pytest.mark.asyncio
async def test_closed_settlement_immutable_and_workshop_parts_tyre(client, make_user):
    await make_user("acc_p9@deshline.bd", "01711000090", ["accounts", "workshop_engineer", "ops_manager"])
    res = await client.post("/api/v1/auth/login", json={"identifier": "acc_p9@deshline.bd", "password": "Secret123!"})
    h = {"Authorization": f"Bearer {res.json()['access_token']}"}

    owner = (await client.post("/api/v1/fleet/owners", headers=h, json={"name": "Rahman Travels", "phone": "01711111199"})).json()
    stmt = (
        await client.post(
            "/api/v1/accounts/owner-settlements",
            headers=h,
            json={"owner_id": owner["id"], "period_start": "2026-12-01", "period_end": "2026-12-15"},
        )
    ).json()
    closed = await client.post(f"/api/v1/accounts/owner-settlements/{stmt['id']}/close", headers=h)
    assert closed.json()["status"] == "CLOSED"

    # Editing closed statement must be blocked (400)
    edit_closed = await client.post(
        f"/api/v1/accounts/owner-settlements/{stmt['id']}/adjustments",
        headers=h,
        json={"amount_poisha": -5000, "reason": "Late refund"},
    )
    assert edit_closed.status_code == 400

    # Tyre cost per km
    tyre = (
        await client.post(
            "/api/v1/accounts/workshop/tyres",
            headers=h,
            json={"serial_no": "TYR-001", "brand": "MRF", "purchase_cost_poisha": 3000000, "installed_km": 10000},
        )
    ).json()
    cpk = (await client.get(f"/api/v1/accounts/workshop/tyres/{tyre['id']}/cost-per-km?current_km=40000", headers=h)).json()
    assert cpk["km_run"] == 30000
    assert cpk["cost_per_km_poisha"] == 100
