import pytest


@pytest.mark.asyncio
async def test_health(client):
    res = await client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


@pytest.mark.asyncio
async def test_login_refresh_rotation_and_lockout(client, make_user):
    await make_user("clerk@deshline.bd", "01711000001", ["booking_clerk"])

    # Wrong password 5 times -> lockout
    for _ in range(5):
        r = await client.post(
            "/api/v1/auth/login",
            json={"identifier": "clerk@deshline.bd", "password": "wrong"},
        )
        assert r.status_code == 401

    locked = await client.post(
        "/api/v1/auth/login",
        json={"identifier": "clerk@deshline.bd", "password": "Secret123!"},
    )
    assert locked.status_code == 423


@pytest.mark.asyncio
async def test_login_success_and_refresh_rotation(client, make_user):
    await make_user("ops@deshline.bd", "01711000002", ["ops_manager"])
    login_res = await client.post(
        "/api/v1/auth/login",
        json={"identifier": "01711000002", "password": "Secret123!"},
    )
    assert login_res.status_code == 200
    data = login_res.json()
    assert "access_token" in data
    assert "ops_manager" in data["user"]["roles"]
    old_cookie = login_res.cookies.get("refresh_token")
    assert old_cookie

    # Refresh rotates cookie
    ref_res = await client.post("/api/v1/auth/refresh", cookies={"refresh_token": old_cookie})
    assert ref_res.status_code == 200
    new_cookie = ref_res.cookies.get("refresh_token")
    assert new_cookie and new_cookie != old_cookie

    # Reusing old cookie must fail
    reuse_res = await client.post("/api/v1/auth/refresh", cookies={"refresh_token": old_cookie})
    assert reuse_res.status_code == 401


@pytest.mark.asyncio
async def test_rbac_blocks_non_admin_from_audit_logs(client, make_user):
    await make_user("lineman@deshline.bd", "01711000003", ["lineman"])
    login_res = await client.post(
        "/api/v1/auth/login",
        json={"identifier": "lineman@deshline.bd", "password": "Secret123!"},
    )
    token = login_res.json()["access_token"]
    res = await client.get("/api/v1/admin/audit-logs", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_file_upload_magic_bytes_and_size(client, make_user):
    await make_user("sup@deshline.bd", "01711000004", ["supervisor"])
    login_res = await client.post(
        "/api/v1/auth/login",
        json={"identifier": "sup@deshline.bd", "password": "Secret123!"},
    )
    token = login_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Reject fake PNG (invalid magic bytes)
    bad = await client.post(
        "/api/v1/files/upload",
        headers=headers,
        files={"file": ("evil.png", b"#!/bin/sh\necho hi", "image/png")},
    )
    assert bad.status_code == 400

    # Accept valid PNG header
    valid_png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
    ok = await client.post(
        "/api/v1/files/upload",
        headers=headers,
        files={"file": ("receipt.png", valid_png, "image/png")},
    )
    assert ok.status_code == 201
    file_id = ok.json()["id"]

    url_res = await client.get(f"/api/v1/files/{file_id}/url", headers=headers)
    assert url_res.status_code == 200
    assert "mock-s3.local" in url_res.json()["url"]
