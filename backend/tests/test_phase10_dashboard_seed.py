import pytest
from app.api.v1.dashboard import compute_trip_risk_score
from app.seed import seed_database


def test_risk_score_rule_based():
    high = compute_trip_risk_score(booked_pct=15.0, hours_to_departure=2.0, est_cost_poisha=600000, est_rev_poisha=200000)
    assert high["risk_score"] >= 60
    assert high["suggestion"] == "CONSIDER_MERGE_OR_STANDBY"

    ok = compute_trip_risk_score(booked_pct=85.0, hours_to_departure=5.0, est_cost_poisha=600000, est_rev_poisha=1200000)
    assert ok["risk_score"] == 0
    assert ok["suggestion"] == "OK"


@pytest.mark.asyncio
async def test_seed_idempotent_and_dashboard_summary(db_session, client):
    res1 = await seed_database(db_session)
    assert res1["routes"] == 10
    assert res1["bus_types"] == 10
    assert res1["roles"] == 11

    # Re-running seed must be idempotent
    res2 = await seed_database(db_session)
    assert res2["routes"] == 10

    login = await client.post("/api/v1/auth/login", json={"identifier": "ops_manager@demo.deshline.bd", "password": "DemoPass123!"})
    assert login.status_code == 200
    h = {"Authorization": f"Bearer {login.json()['access_token']}"}
    dash = await client.get("/api/v1/dashboard/summary", headers=h)
    assert dash.status_code == 200
    assert "occupancy_pct" in dash.json()
    assert "trip_risks" in dash.json()
