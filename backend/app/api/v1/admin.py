import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, EmailStr
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_roles, write_audit_log
from app.core.database import get_db
from app.core.security import hash_password
from app.models.auth import AuditLog, Role, SystemSetting, User

router = APIRouter(prefix="/admin", tags=["admin"])


class CreateUserRequest(BaseModel):
    email: EmailStr
    phone: str
    full_name: str
    password: str
    roles: list[str]
    counter_id: uuid.UUID | None = None


class UpdateSettingRequest(BaseModel):
    value_json: dict


@router.get("/roles")
async def list_roles(
    _: User = Depends(require_roles("super_admin", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    rows = (await db.execute(select(Role).order_by(Role.code))).scalars().all()
    return [{"id": str(r.id), "code": r.code, "name": r.name} for r in rows]


@router.get("/users")
async def list_users(
    _: User = Depends(require_roles("super_admin")),
    db: AsyncSession = Depends(get_db),
):
    users = (await db.execute(select(User).order_by(User.created_at.desc()))).scalars().all()
    return [
        {
            "id": str(u.id),
            "email": u.email,
            "phone": u.phone,
            "full_name": u.full_name,
            "is_active": u.is_active,
            "counter_id": str(u.counter_id) if u.counter_id else None,
            "roles": [r.code for r in u.roles],
        }
        for u in users
    ]


@router.post("/users", status_code=status.HTTP_201_CREATED)
async def create_user(
    body: CreateUserRequest,
    request: Request,
    actor: User = Depends(require_roles("super_admin")),
    db: AsyncSession = Depends(get_db),
):
    existing = (
        await db.execute(select(User).where((User.email == body.email) | (User.phone == body.phone)))
    ).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=400, detail="Email or phone already registered")

    role_rows = (await db.execute(select(Role).where(Role.code.in_(body.roles)))).scalars().all()
    if len(role_rows) != len(set(body.roles)):
        raise HTTPException(status_code=400, detail="One or more invalid role codes")

    user = User(
        email=body.email,
        phone=body.phone,
        full_name=body.full_name,
        password_hash=hash_password(body.password),
        counter_id=body.counter_id,
        roles=list(role_rows),
    )
    db.add(user)
    await db.flush()
    await write_audit_log(
        db,
        actor_id=actor.id,
        action="USER_CREATED",
        entity_type="user",
        entity_id=str(user.id),
        after_json={"email": user.email, "roles": body.roles},
        request=request,
    )
    await db.commit()
    return {"id": str(user.id), "email": user.email, "roles": body.roles}


@router.patch("/users/{user_id}/toggle-active")
async def toggle_user_active(
    user_id: uuid.UUID,
    _: User = Depends(require_roles("super_admin")),
    db: AsyncSession = Depends(get_db),
):
    u = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if not u:
        raise HTTPException(status_code=404, detail="User not found")
    u.is_active = not u.is_active
    await db.commit()
    return {"id": str(u.id), "is_active": u.is_active}


@router.get("/audit-logs")
async def list_audit_logs(
    limit: int = 100,
    _: User = Depends(require_roles("super_admin")),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(min(limit, 500)))
    ).scalars().all()
    return [
        {
            "id": str(a.id),
            "actor_id": str(a.actor_id) if a.actor_id else None,
            "action": a.action,
            "entity_type": a.entity_type,
            "entity_id": a.entity_id,
            "reason": a.reason,
            "before_json": a.before_json,
            "after_json": a.after_json,
            "created_at": a.created_at.isoformat(),
        }
        for a in rows
    ]


@router.get("/settings")
async def list_settings(
    _: User = Depends(require_roles("super_admin", "ops_manager")),
    db: AsyncSession = Depends(get_db),
):
    rows = (await db.execute(select(SystemSetting))).scalars().all()
    return {s.key: s.value_json for s in rows}


@router.put("/settings/{key}")
async def upsert_setting(
    key: str,
    body: UpdateSettingRequest,
    request: Request,
    actor: User = Depends(require_roles("super_admin")),
    db: AsyncSession = Depends(get_db),
):
    row = (await db.execute(select(SystemSetting).where(SystemSetting.key == key))).scalar_one_or_none()
    before = row.value_json if row else None
    if row:
        row.value_json = body.value_json
        row.updated_by = actor.id
        row.updated_at = datetime.now(timezone.utc)
    else:
        row = SystemSetting(
            key=key,
            value_json=body.value_json,
            updated_by=actor.id,
            updated_at=datetime.now(timezone.utc),
        )
        db.add(row)
    await write_audit_log(
        db,
        actor_id=actor.id,
        action="SETTING_UPDATED",
        entity_type="system_setting",
        entity_id=key,
        before_json=before,
        after_json=body.value_json,
        request=request,
    )
    await db.commit()
    return {"key": key, "value_json": row.value_json}
