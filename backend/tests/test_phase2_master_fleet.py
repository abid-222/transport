import pytest


async def _login(client, identifier: str, password: str = "Secret123!") -> dict[str, str]:
    res = await client.post("/api/v1/auth/login", json={"identifier": identifier, "password": password})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


@pytest.mark.asyncio
async def test_brta_non_ac_cap_and_eid_priority_fare_lookup(client, make_user):
    await make_user("ops2@deshline.bd", "01711000010", ["ops_manager"])
    headers = await _login(client, "ops2@deshline.bd")

    t1 = (await client.post("/api/v1/master/terminals", headers=headers, json={"code": "DHK", "name": "Gabtoli", "city": "Dhaka"})).json()
    t2 = (await client.post("/api/v1/master/terminals", headers=headers, json={"code": "CTG", "name": "Dampara", "city": "Chattogram"})).json()

    route = (
        await client.post(
            "/api/v1/master/routes",
            headers=headers,
            json={
                "code": "DHK-CTG",
                "name": "Dhaka to Chattogram",
                "origin_terminal_id": t1["id"],
                "destination_terminal_id": t2["id"],
                "distance_km": 250.0,
                "estimated_duration_min": 360,
                "stops": [
                    {"terminal_id": t1["id"], "sequence_no": 1, "stop_type": "BOARDING", "offset_minutes": 0, "distance_from_origin_km": 0},
                    {"terminal_id": t2["id"], "sequence_no": 2, "stop_type": "BOARDING", "offset_minutes": 360, "distance_from_origin_km": 250},
                ],
            },
        )
    ).json()
    assert route["is_long_trip"] is True

    reg_chart = (
        await client.post(
            "/api/v1/master/fare-charts",
            headers=headers,
            json={
                "name": "Regular 2026",
                "effective_from": "2026-01-01",
                "effective_to": "2026-12-31",
                "priority": 1,
                "is_eid_special": False,
                "max_non_ac_rate_per_km_poisha": 220,
            },
        )
    ).json()

    # Exceeding BRTA cap (250 * 220 = 55000 poisha = 550 BDT) must fail
    bad_rule = await client.post(
        "/api/v1/master/fare-rules",
        headers=headers,
        json={
            "fare_chart_id": reg_chart["id"],
            "route_id": route["id"],
            "from_stop_seq": 1,
            "to_stop_seq": 2,
            "bus_class": "NON_AC",
            "fare_poisha": 60000,
        },
    )
    assert bad_rule.status_code == 400

    # Valid Non-AC fare
    ok_rule = await client.post(
        "/api/v1/master/fare-rules",
        headers=headers,
        json={
            "fare_chart_id": reg_chart["id"],
            "route_id": route["id"],
            "from_stop_seq": 1,
            "to_stop_seq": 2,
            "bus_class": "NON_AC",
            "fare_poisha": 55000,
        },
    )
    assert ok_rule.status_code == 201

    # Eid chart with higher priority overrides AC fare on Eid dates
    eid_chart = (
        await client.post(
            "/api/v1/master/fare-charts",
            headers=headers,
            json={
                "name": "Eid Special",
                "effective_from": "2026-06-01",
                "effective_to": "2026-06-15",
                "priority": 10,
                "is_eid_special": True,
                "max_non_ac_rate_per_km_poisha": 220,
            },
        )
    ).json()

    await client.post(
        "/api/v1/master/fare-rules",
        headers=headers,
        json={
            "fare_chart_id": reg_chart["id"],
            "route_id": route["id"],
            "from_stop_seq": 1,
            "to_stop_seq": 2,
            "bus_class": "AC",
            "fare_poisha": 120000,
        },
    )
    await client.post(
        "/api/v1/master/fare-rules",
        headers=headers,
        json={
            "fare_chart_id": eid_chart["id"],
            "route_id": route["id"],
            "from_stop_seq": 1,
            "to_stop_seq": 2,
            "bus_class": "AC",
            "fare_poisha": 150000,
        },
    )

    # On Eid date -> 150000
    eid_lookup = await client.get(
        f"/api/v1/master/fares/lookup?route_id={route['id']}&from_stop_seq=1&to_stop_seq=2&bus_class=AC&travel_date=2026-06-05",
        headers=headers,
    )
    assert eid_lookup.status_code == 200
    assert eid_lookup.json()["fare_poisha"] == 150000
    assert eid_lookup.json()["is_eid_special"] is True

    # Outside Eid date -> 120000
    reg_lookup = await client.get(
        f"/api/v1/master/fares/lookup?route_id={route['id']}&from_stop_seq=1&to_stop_seq=2&bus_class=AC&travel_date=2026-07-05",
        headers=headers,
    )
    assert reg_lookup.status_code == 200
    assert reg_lookup.json()["fare_poisha"] == 120000


@pytest.mark.asyncio
async def test_fleet_bus_type_separation(client, make_user):
    await make_user("ops3@deshline.bd", "01711000011", ["ops_manager"])
    headers = await _login(client, "ops3@deshline.bd")

    bt = (
        await client.post(
            "/api/v1/fleet/bus-types",
            headers=headers,
            json={
                "code": "SC-2X2-40",
                "name": "Scania 2x2 40 Seat",
                "bus_class": "AC",
                "layout_type": "2x2",
                "total_seats": 40,
                "has_upper_deck": False,
                "layout_json": {"rows": 10, "cols": 4},
            },
        )
    ).json()
    owner = (
        await client.post(
            "/api/v1/fleet/owners",
            headers=headers,
            json={"name": "DeshLine Owned", "phone": "01700000000", "is_company_owned": True},
        )
    ).json()
    bus = (
        await client.post(
            "/api/v1/fleet/buses",
            headers=headers,
            json={
                "registration_no": "DHAKA-METRO-BA-11-1234",
                "bus_type_id": bt["id"],
                "owner_id": owner["id"],
                "odometer_km": 42000,
                "status": "FIT",
            },
        )
    )
    assert bus.status_code == 201
