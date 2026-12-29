from datetime import datetime, timezone
import pytest


async def _login(client, identifier: str) -> dict[str, str]:
    res = await client.post("/api/v1/auth/login", json={"identifier": identifier, "password": "Secret123!"})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


@pytest.mark.asyncio
async def test_lineman_conflict_idempotency_waybill_and_checker(client, make_user):
    await make_user("ops_p7@deshline.bd", "01711000070", ["ops_manager"])
    await make_user("line_p7@deshline.bd", "01711000071", ["lineman"])
    await make_user("sup_p7@deshline.bd", "01711000072", ["supervisor"])
    await make_user("chk_p7@deshline.bd", "01711000073", ["checker"])

    ops_h = await _login(client, "ops_p7@deshline.bd")
    line_h = await _login(client, "line_p7@deshline.bd")
    sup_h = await _login(client, "sup_p7@deshline.bd")
    chk_h = await _login(client, "chk_p7@deshline.bd")

    t1 = (await client.post("/api/v1/master/terminals", headers=ops_h, json={"code": "DHK7", "name": "Dhaka", "city": "Dhaka"})).json()
    t2 = (await client.post("/api/v1/master/terminals", headers=ops_h, json={"code": "SYL7", "name": "Sylhet", "city": "Sylhet"})).json()
    route = (
        await client.post(
            "/api/v1/master/routes",
            headers=ops_h,
            json={
                "code": "DHK-SYL7",
                "name": "Dhaka-Sylhet",
                "origin_terminal_id": t1["id"],
                "destination_terminal_id": t2["id"],
                "distance_km": 240,
                "estimated_duration_min": 330,
                "stops": [
                    {"terminal_id": t1["id"], "sequence_no": 1, "stop_type": "BOARDING", "offset_minutes": 0, "distance_from_origin_km": 0},
                    {"terminal_id": t2["id"], "sequence_no": 2, "stop_type": "BOARDING", "offset_minutes": 330, "distance_from_origin_km": 240},
                ],
            },
        )
    ).json()
    bt = (await client.post("/api/v1/fleet/bus-types", headers=ops_h, json={"code": "NAC-7", "name": "NonAC", "bus_class": "NON_AC", "layout_type": "2x2", "total_seats": 4, "layout_json": {}})).json()
    today = datetime.now(timezone.utc).date()
    trip = (
        await client.post(
            "/api/v1/schedules/trips",
            headers=ops_h,
            json={"route_id": route["id"], "bus_type_id": bt["id"], "service_date": today.isoformat(), "departure_utc": datetime.now(timezone.utc).isoformat()},
        )
    ).json()

    # Lineman idempotent sync + conflict detection
    s1 = await client.post(
        "/api/v1/ops/lineman/serial",
        headers=line_h,
        json={"trip_id": trip["id"], "terminal_id": t1["id"], "serial_no": 1, "bay_no": "B-2", "idempotency_key": "lineman-1"},
    )
    assert s1.status_code == 201
    s1_dup = await client.post(
        "/api/v1/ops/lineman/serial",
        headers=line_h,
        json={"trip_id": trip["id"], "terminal_id": t1["id"], "serial_no": 1, "bay_no": "B-2", "idempotency_key": "lineman-1"},
    )
    assert s1_dup.json()["idempotent_replay"] is True

    # Different idempotency key with conflicting serial -> 409
    s_conf = await client.post(
        "/api/v1/ops/lineman/serial",
        headers=line_h,
        json={"trip_id": trip["id"], "terminal_id": t1["id"], "serial_no": 2, "bay_no": "B-3", "idempotency_key": "lineman-2"},
    )
    assert s_conf.status_code == 409

    # Waybill + Checker provisional offline log
    wb = await client.post("/api/v1/ops/supervisor/waybill", headers=sup_h, json={"trip_id": trip["id"], "stop_seq": 1, "passenger_count": 28, "cash_collected_poisha": 0})
    assert wb.status_code == 201

    cl = await client.post(
        "/api/v1/ops/checker/log",
        headers=chk_h,
        json={"trip_id": trip["id"], "tickets_checked": 28, "irregularities_found": 0, "is_provisional": True, "idempotency_key": "chk-1"},
    )
    assert cl.status_code == 201
    assert cl.json()["is_provisional"] is True
