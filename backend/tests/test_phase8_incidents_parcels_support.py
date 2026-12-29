import uuid
import pytest


async def _login(client, identifier: str) -> dict[str, str]:
    res = await client.post("/api/v1/auth/login", json={"identifier": identifier, "password": "Secret123!"})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


@pytest.mark.asyncio
async def test_parcel_otp_complaint_sla_and_lost_found(client, make_user):
    await make_user("ops_p8@deshline.bd", "01711000080", ["ops_manager"])
    ops_h = await _login(client, "ops_p8@deshline.bd")

    t1 = (await client.post("/api/v1/master/terminals", headers=ops_h, json={"code": "DHK8", "name": "Dhaka", "city": "Dhaka"})).json()
    area = (await client.post("/api/v1/master/counter-areas", headers=ops_h, json={"terminal_id": t1["id"], "name": "Cargo"})).json()
    ctr = (await client.post("/api/v1/master/counters", headers=ops_h, json={"counter_area_id": area["id"], "code": "C-08", "name": "C8"})).json()

    # Parcel booking -> OTP verification -> DELIVERED
    p = (
        await client.post(
            "/api/v1/support/parcels",
            headers=ops_h,
            json={
                "counter_id": ctr["id"],
                "sender_name": "Hasan",
                "sender_phone": "01711111111",
                "receiver_name": "Kamal",
                "receiver_phone": "01722222222",
                "weight_kg": 4.5,
                "item_type": "Documents",
                "charge_poisha": 30000,
            },
        )
    ).json()
    otp = p["delivery_otp_preview"]
    bad_deliv = await client.post(f"/api/v1/support/parcels/{p['id']}/deliver", headers=ops_h, json={"otp": "000000"})
    assert bad_deliv.status_code == 400
    ok_deliv = await client.post(f"/api/v1/support/parcels/{p['id']}/deliver", headers=ops_h, json={"otp": otp})
    assert ok_deliv.status_code == 200
    assert ok_deliv.json()["status"] == "DELIVERED"

    # Complaint + Escalation
    cmp = (
        await client.post(
            "/api/v1/support/complaints",
            headers=ops_h,
            json={"category": "AC_FAILURE", "passenger_name": "Nadia", "passenger_phone": "01733333333", "description": "AC not cooling"},
        )
    ).json()
    esc = await client.post(f"/api/v1/support/complaints/{cmp['id']}/escalate", headers=ops_h)
    assert esc.json()["status"] == "ESCALATED"

    # Lost & Found handover
    lnf = (
        await client.post(
            "/api/v1/support/lost-and-found",
            headers=ops_h,
            json={"seat_label": "B2", "item_description": "Black leather bag", "storage_location": "Gabtoli Locker 4"},
        )
    ).json()
    handover = await client.post(
        f"/api/v1/support/lost-and-found/{lnf['id']}/handover",
        headers=ops_h,
        json={"claimant_name": "Tariq", "claimant_phone": "01744444444", "claimant_id_no": "NID-123456"},
    )
    assert handover.json()["status"] == "CLAIMED"
