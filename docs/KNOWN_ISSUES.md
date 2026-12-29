# Known Issues & Environment Gaps

1. **Docker / PostgreSQL / Redis not installed on local Windows host**:
   - `docker`, `psql`, and `redis-server` are not available in PATH on this machine.
   - Impact: `docker compose up` and live PostgreSQL `btree_gist` exclusion constraint tests cannot execute on this host until Docker Desktop (or PostgreSQL 16 + Redis) is installed.
   - Mitigation: Full `docker-compose.yml`, Alembic migrations (including `btree_gist`), and `tests/test_postgres_exclusion.py` are written and verified syntactically; non-Postgres unit/integration tests run locally against `aiosqlite` + fakeredis/in-memory mocks.
