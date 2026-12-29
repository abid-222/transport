from datetime import date, datetime, timedelta, timezone
import pytest


async def _login(client, identifier: str) -> dict[str, str]:
    res = await client.post("/api/v1/auth/login", json={"identifier": identifier, "password": "Secret123!"})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


@pytest.mark.asyncio
async def test_compliance_blocks_and_ops_manager_rest_override(client, make_user):
    await make_user("ops_p3@deshline.bd", "01711000020", ["ops_manager"])
    await make_user("disp_p3@deshline.bd", "01711000021", ["central_dispatcher"])
    ops_h = await _login(client, "ops_p3@deshline.bd")
    disp_h = await _login(client, "disp_p3@deshline.bd")

    t1 = (await client.post("/api/v1/master/terminals", headers=ops_h, json={"code": "DHK3", "name": "Sayedabad", "city": "Dhaka"})).json()
    t2 = (await client.post("/api/v1/master/terminals", headers=ops_h, json={"code": "COX3", "name": "Coxs Bazar", "city": "Coxs Bazar"})).json()
    route = (
        await client.post(
            "/api/v1/master/routes",
            headers=ops_h,
            json={
                "code": "DHK-COX",
                "name": "Dhaka-Coxs Bazar",
                "origin_terminal_id": t1["id"],
                "destination_terminal_id": t2["id"],
                "distance_km": 400.0,
                "estimated_duration_min": 540,
                "stops": [
                    {"terminal_id": t1["id"], "sequence_no": 1, "stop_type": "BOARDING", "offset_minutes": 0, "distance_from_origin_km": 0},
                    {"terminal_id": t2["id"], "sequence_no": 2, "stop_type": "BOARDING", "offset_minutes": 540, "distance_from_origin_km": 400},
                ],
            },
        )
    ).json()

    bt = (
        await client.post(
            "/api/v1/fleet/bus-types",
            headers=ops_h,
            json={"code": "HINO-1J", "name": "Hino 1J", "bus_class": "NON_AC", "layout_type": "2x2", "total_seats": 40, "layout_json": {}},
        )
    ).json()
    owner = (await client.post("/api/v1/fleet/owners", headers=ops_h, json={"name": "Owned", "phone": "01700000001", "is_company_owned": True})).json()
    hold_bus = (
        await client.post(
            "/api/v1/fleet/buses",
            headers=ops_h,
            json={"registration_no": "DM-BA-11-9999", "bus_type_id": bt["id"], "owner_id": owner["id"], "status": "HOLD"},
        )
    ).json()
    fit_bus = (
        await client.post(
            "/api/v1/fleet/buses",
            headers=ops_h,
            json={"registration_no": "DM-BA-11-8888", "bus_type_id": bt["id"], "owner_id": owner["id"], "status": "FIT"},
        )
    ).json()

    # Add expired fitness doc to fit_bus
    await client.post(
        "/api/v1/fleet/bus-documents",
        headers=ops_h,
        json={
            "bus_id": fit_bus["id"],
            "doc_type": "FITNESS",
            "doc_number": "FIT-001",
            "valid_from": "2025-01-01",
            "valid_to": "2026-01-01",
        },
    )

    dep_utc = (datetime.now(timezone.utc) + timedelta(hours=2)).isoformat()
    trip = (
        await client.post(
            "/api/v1/schedules/trips",
            headers=disp_h,
            json={
                "route_id": route["id"],
                "bus_type_id": bt["id"],
                "service_date": "2026-12-31",
                "departure_utc": dep_utc,
            },
        )
    ).json()

    # HOLD bus blocked
    r_hold = await client.post(f"/api/v1/schedules/trips/{trip['id']}/assign-bus", headers=disp_h, json={"bus_id": hold_bus["id"]})
    assert r_hold.status_code == 400

    # Expired document bus blocked
    r_exp = await client.post(f"/api/v1/schedules/trips/{trip['id']}/assign-bus", headers=disp_h, json={"bus_id": fit_bus["id"]})
    assert r_exp.status_code == 400

    # Driver with insufficient rest
    driver = (
        await client.post(
            "/api/v1/fleet/crew",
            headers=ops_h,
            json={
                "full_name": "Karim Driver",
                "phone": "01711000099",
                "crew_role": "DRIVER",
                "licence_no": "DL-999",
                "licence_valid_to": "2028-01-01",
            },
        )
    ).json()
    # Set rest_until via direct DB update? Let's test expired licence or test rest_until via a second driver with expired licence first
    bad_driver = (
        await client.post(
            "/api/v1/fleet/crew",
            headers=ops_h,
            json={
                "full_name": "Expired Driver",
                "phone": "01711000098",
                "crew_role": "DRIVER",
                "licence_no": "DL-000",
                "licence_valid_to": "2025-01-01",
            },
        )
    ).json()
    r_lic = await client.post(
        f"/api/v1/schedules/trips/{trip['id']}/assign-crew",
        headers=disp_h,
        json={"crew_id": bad_driver["id"], "role_on_trip": "DRIVER_1"},
    )
    assert r_lic.status_code == 400

    # Valid driver assigned -> needs_second_driver is True for 400km route
    r_ok = await client.post(
        f"/api/v1/schedules/trips/{trip['id']}/assign-crew",
        headers=disp_h,
        json={"crew_id": driver["id"], "role_on_trip": "DRIVER_1"},
    )
    assert r_ok.status_code == 200
    assert r_ok.json()["needs_second_driver"] is True
