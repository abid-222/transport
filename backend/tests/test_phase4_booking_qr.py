import asyncio
from datetime import datetime, timedelta, timezone
import pytest


async def _login(client, identifier: str) -> dict[str, str]:
    res = await client.post("/api/v1/auth/login", json={"identifier": identifier, "password": "Secret123!"})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


@pytest.mark.asyncio
async def test_segment_resale_no_overlap_and_simultaneous_booking(client, make_user):
    await make_user("ops_p4@deshline.bd", "01711000030", ["ops_manager"])
    ops_h = await _login(client, "ops_p4@deshline.bd")

    t1 = (await client.post("/api/v1/master/terminals", headers=ops_h, json={"code": "DHK4", "name": "Dhaka", "city": "Dhaka"})).json()
    area = (await client.post("/api/v1/master/counter-areas", headers=ops_h, json={"terminal_id": t1["id"], "name": "Main Hall"})).json()
    ctr = (await client.post("/api/v1/master/counters", headers=ops_h, json={"counter_area_id": area["id"], "code": "C-01", "name": "Counter 1"})).json()

    await make_user("clerk_p4@deshline.bd", "01711000031", ["booking_clerk"], counter_id=__import__("uuid").UUID(ctr["id"]))
    clerk_h = await _login(client, "clerk_p4@deshline.bd")
    t2 = (await client.post("/api/v1/master/terminals", headers=ops_h, json={"code": "COM4", "name": "Comilla", "city": "Comilla"})).json()
    t3 = (await client.post("/api/v1/master/terminals", headers=ops_h, json={"code": "CTG4", "name": "Chattogram", "city": "Chattogram"})).json()

    route = (
        await client.post(
            "/api/v1/master/routes",
            headers=ops_h,
            json={
                "code": "DHK-COM-CTG",
                "name": "Dhaka-Comilla-Chattogram",
                "origin_terminal_id": t1["id"],
                "destination_terminal_id": t3["id"],
                "distance_km": 250,
                "estimated_duration_min": 360,
                "stops": [
                    {"terminal_id": t1["id"], "sequence_no": 1, "stop_type": "BOARDING", "offset_minutes": 0, "distance_from_origin_km": 0},
                    {"terminal_id": t2["id"], "sequence_no": 2, "stop_type": "BOTH", "offset_minutes": 120, "distance_from_origin_km": 100},
                    {"terminal_id": t3["id"], "sequence_no": 3, "stop_type": "BOARDING", "offset_minutes": 360, "distance_from_origin_km": 250},
                ],
            },
        )
    ).json()

    bt = (
        await client.post(
            "/api/v1/fleet/bus-types",
            headers=ops_h,
            json={"code": "AC-40", "name": "AC 40", "bus_class": "AC", "layout_type": "2x2", "total_seats": 4, "layout_json": {}},
        )
    ).json()
    dep = (datetime.now(timezone.utc) + timedelta(hours=5)).isoformat()
    trip = (
        await client.post(
            "/api/v1/schedules/trips",
            headers=ops_h,
            json={"route_id": route["id"], "bus_type_id": bt["id"], "service_date": "2026-12-31", "departure_utc": dep},
        )
    ).json()

    seat_map = (await client.get(f"/api/v1/bookings/trips/{trip['id']}/seats?from_stop_seq=1&to_stop_seq=3", headers=clerk_h)).json()
    seat_a1 = seat_map["seats"][0]["seat_id"]

    # Hold segment [1, 2)
    h1 = await client.post(
        "/api/v1/bookings/hold",
        headers=clerk_h,
        json={
            "trip_id": trip["id"],
            "seat_ids": [seat_a1],
            "from_stop_seq": 1,
            "to_stop_seq": 2,
            "passenger_name": "Rahim",
            "passenger_phone": "01711111111",
        },
    )
    assert h1.status_code == 201

    # Non-overlapping segment [2, 3) on SAME seat must succeed!
    h2 = await client.post(
        "/api/v1/bookings/hold",
        headers=clerk_h,
        json={
            "trip_id": trip["id"],
            "seat_ids": [seat_a1],
            "from_stop_seq": 2,
            "to_stop_seq": 3,
            "passenger_name": "Karim",
            "passenger_phone": "01722222222",
        },
    )
    assert h2.status_code == 201

    # Overlapping segment [1, 3) on SAME seat must fail (409)
    h_overlap = await client.post(
        "/api/v1/bookings/hold",
        headers=clerk_h,
        json={
            "trip_id": trip["id"],
            "seat_ids": [seat_a1],
            "from_stop_seq": 1,
            "to_stop_seq": 3,
            "passenger_name": "Overlap",
            "passenger_phone": "01733333333",
        },
    )
    assert h_overlap.status_code == 409

    # Confirm h1 -> get Ed25519 QR signature & verify
    conf = await client.post(
        f"/api/v1/bookings/{h1.json()['booking_id']}/confirm",
        headers=clerk_h,
        json={"payment_provider": "CASH", "idempotency_key": "pay-1"},
    )
    assert conf.status_code == 200
    conf_data = conf.json()
    assert conf_data["qr_signature"]

    ver = await client.post(
        "/api/v1/bookings/verify-qr",
        json={"payload": conf_data["qr_payload"], "signature": conf_data["qr_signature"]},
    )
    assert ver.status_code == 200
    assert ver.json()["valid"] is True

    # Reprint increments count
    rep = await client.post(f"/api/v1/bookings/{conf_data['pnr_code']}/reprint", headers=clerk_h)
    assert rep.status_code == 200
    assert rep.json()["reprint_count"] == 1
    assert rep.json()["is_duplicate"] is True

    # Simultaneous booking on seat_a2 -> at most 1 succeeds
    seat_a2 = seat_map["seats"][1]["seat_id"]
    results = await asyncio.gather(
        client.post(
            "/api/v1/bookings/hold",
            headers=clerk_h,
            json={
                "trip_id": trip["id"],
                "seat_ids": [seat_a2],
                "from_stop_seq": 1,
                "to_stop_seq": 3,
                "passenger_name": "Race A",
                "passenger_phone": "01744444441",
            },
        ),
        client.post(
            "/api/v1/bookings/hold",
            headers=clerk_h,
            json={
                "trip_id": trip["id"],
                "seat_ids": [seat_a2],
                "from_stop_seq": 1,
                "to_stop_seq": 3,
                "passenger_name": "Race B",
                "passenger_phone": "01744444442",
            },
        ),
    )
    statuses = sorted([r.status_code for r in results])
    assert statuses == [201, 409]
