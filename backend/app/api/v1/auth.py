from collections import defaultdict
from datetime import datetime, timedelta, timezone
import time
from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, write_audit_log
from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import (
    create_access_token,
    generate_refresh_token,
    hash_refresh_token,
    verify_password,
)
from app.models.auth import RefreshToken, User

router = APIRouter(prefix="/auth", tags=["auth"])

# In-memory sliding window login rate limiter (5 req / 60s per IP+identifier)
_login_rate_bucket: dict[str, list[float]] = defaultdict(list)


def _check_rate_limit(key: str, limit: int = 10, window_sec: int = 60) -> None:
    now = time.monotonic()
    hits = [t for t in _login_rate_bucket[key] if now - t < window_sec]
    if len(hits) >= limit:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many login attempts. Please wait a minute.",
        )
    hits.append(now)
    _login_rate_bucket[key] = hits


class LoginRequest(BaseModel):
    identifier: str  # email or phone
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: dict


@router.post("/login", response_model=TokenResponse)
async def login(
    body: LoginRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    settings = get_settings()
    ip = request.client.host if request.client else "unknown"
    _check_rate_limit(f"{ip}:{body.identifier}")

    stmt = select(User).where(
        (User.email == body.identifier) | (User.phone == body.identifier)
    )
    user = (await db.execute(stmt)).scalar_one_or_none()

    now = datetime.now(timezone.utc)
    if user and user.locked_until:
        locked_until = (
            user.locked_until.replace(tzinfo=timezone.utc)
            if user.locked_until.tzinfo is None
            else user.locked_until
        )
        if locked_until > now:
            raise HTTPException(
                status_code=status.HTTP_423_LOCKED,
                detail="Account temporarily locked due to failed login attempts.",
            )

    if not user or not verify_password(body.password, user.password_hash):
        if user:
            user.failed_attempts += 1
            if user.failed_attempts >= 5:
                user.locked_until = now + timedelta(minutes=15)
            await write_audit_log(
                db,
                actor_id=user.id,
                action="LOGIN_FAILED",
                entity_type="user",
                entity_id=str(user.id),
                request=request,
            )
            await db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")

    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account disabled")

    user.failed_attempts = 0
    user.locked_until = None

    roles = [r.code for r in user.roles]
    access_token = create_access_token(
        subject=str(user.id),
        roles=roles,
        counter_id=str(user.counter_id) if user.counter_id else None,
    )
    raw_refresh, hashed_refresh = generate_refresh_token()
    refresh_row = RefreshToken(
        user_id=user.id,
        token_hash=hashed_refresh,
        expires_at=now + timedelta(hours=settings.REFRESH_TOKEN_EXPIRE_HOURS),
    )
    db.add(refresh_row)
    await write_audit_log(
        db,
        actor_id=user.id,
        action="LOGIN_SUCCESS",
        entity_type="user",
        entity_id=str(user.id),
        request=request,
    )
    await db.commit()

    response.set_cookie(
        key="refresh_token",
        value=raw_refresh,
        httponly=True,
        secure=settings.APP_ENV == "production",
        samesite="lax",
        max_age=settings.REFRESH_TOKEN_EXPIRE_HOURS * 3600,
        path="/api/v1/auth",
    )

    return TokenResponse(
        access_token=access_token,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user={
            "id": str(user.id),
            "email": user.email,
            "phone": user.phone,
            "full_name": user.full_name,
            "roles": roles,
            "counter_id": str(user.counter_id) if user.counter_id else None,
        },
    )


@router.post("/refresh", response_model=TokenResponse)
async def refresh_session(
    response: Response,
    refresh_token: str | None = Cookie(default=None),
    db: AsyncSession = Depends(get_db),
):
    if not refresh_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing refresh token")
    settings = get_settings()
    token_hash = hash_refresh_token(refresh_token)
    now = datetime.now(timezone.utc)

    row = (
        await db.execute(select(RefreshToken).where(RefreshToken.token_hash == token_hash))
    ).scalar_one_or_none()
    if not row or row.revoked_at is not None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token")
    expires_at = row.expires_at.replace(tzinfo=timezone.utc) if row.expires_at.tzinfo is None else row.expires_at
    if expires_at <= now:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token expired")

    user = (await db.execute(select(User).where(User.id == row.user_id))).scalar_one_or_none()
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User inactive")

    # Rotate refresh token
    raw_new, hashed_new = generate_refresh_token()
    new_row = RefreshToken(
        user_id=user.id,
        token_hash=hashed_new,
        expires_at=now + timedelta(hours=settings.REFRESH_TOKEN_EXPIRE_HOURS),
    )
    db.add(new_row)
    await db.flush()
    row.revoked_at = now
    row.replaced_by = new_row.id
    await db.commit()

    roles = [r.code for r in user.roles]
    access_token = create_access_token(
        subject=str(user.id),
        roles=roles,
        counter_id=str(user.counter_id) if user.counter_id else None,
    )
    response.set_cookie(
        key="refresh_token",
        value=raw_new,
        httponly=True,
        secure=settings.APP_ENV == "production",
        samesite="lax",
        max_age=settings.REFRESH_TOKEN_EXPIRE_HOURS * 3600,
        path="/api/v1/auth",
    )
    return TokenResponse(
        access_token=access_token,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user={
            "id": str(user.id),
            "email": user.email,
            "phone": user.phone,
            "full_name": user.full_name,
            "roles": roles,
            "counter_id": str(user.counter_id) if user.counter_id else None,
        },
    )


@router.post("/logout")
async def logout(
    response: Response,
    refresh_token: str | None = Cookie(default=None),
    db: AsyncSession = Depends(get_db),
):
    if refresh_token:
        token_hash = hash_refresh_token(refresh_token)
        row = (
            await db.execute(select(RefreshToken).where(RefreshToken.token_hash == token_hash))
        ).scalar_one_or_none()
        if row and row.revoked_at is None:
            row.revoked_at = datetime.now(timezone.utc)
            await db.commit()
    response.delete_cookie("refresh_token", path="/api/v1/auth")
    return {"status": "logged_out"}


@router.get("/me")
async def me(user: User = Depends(get_current_user)):
    return {
        "id": str(user.id),
        "email": user.email,
        "phone": user.phone,
        "full_name": user.full_name,
        "roles": [r.code for r in user.roles],
        "counter_id": str(user.counter_id) if user.counter_id else None,
    }
