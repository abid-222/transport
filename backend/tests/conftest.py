import os
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

os.environ["APP_ENV"] = "test"
os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///:memory:"

from app.core.database import Base, get_db  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.main import app  # noqa: E402
from app.models.auth import ROLE_CODES, Role, User  # noqa: E402


@pytest.fixture
async def db_engine():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", echo=False)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
    async with session_factory() as session:
        for code in ROLE_CODES:
            session.add(Role(code=code, name=code.replace("_", " ").title()))
        await session.commit()

    yield engine, session_factory
    await engine.dispose()


@pytest.fixture
async def db_session(db_engine):
    _, session_factory = db_engine
    async with session_factory() as session:
        yield session


@pytest.fixture
async def client(db_engine):
    _, session_factory = db_engine

    async def override_get_db():
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()


@pytest.fixture
async def make_user(db_session: AsyncSession):
    from sqlalchemy import select

    async def _make(
        email: str,
        phone: str,
        roles: list[str],
        password: str = "Secret123!",
        counter_id=None,
    ) -> User:
        role_rows = (
            await db_session.execute(select(Role).where(Role.code.in_(roles)))
        ).scalars().all()
        user = User(
            email=email,
            phone=phone,
            full_name=email.split("@")[0].title(),
            password_hash=hash_password(password),
            roles=list(role_rows),
            counter_id=counter_id,
        )
        db_session.add(user)
        await db_session.commit()
        await db_session.refresh(user)
        return user

    return _make
