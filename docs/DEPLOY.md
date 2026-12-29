# Deployment Guide (Railway Default & Render Alternative)

## Services Required
1. **Static Frontend** (`frontend/dist`): Railway static site or Render Static Site (`render.yaml`).
2. **FastAPI Web Service** (`backend/Dockerfile`): Supports HTTP + WebSockets (`/api/v1/ws/trips/{trip_id}`).
3. **PostgreSQL (Supabase)**:
   - Use **Session Pooler** (port `5432`) if the host lacks IPv6.
   - Manage schema exclusively with `alembic upgrade head` (enables `btree_gist` and RLS on all tables).
   - Never expose Supabase keys to the frontend.
4. **Managed Redis**: Railway Redis or Upstash Redis for seat holds and rate limiting.
5. **Uploads & Backups**:
   - **Production Uploads**: Private Supabase Storage bucket via S3-compatible API (`S3_ENDPOINT_URL`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`).
   - **Daily Backups**: Scheduled cron job running `scripts/backup.sh` to **Cloudflare R2** (`BACKUP_S3_*`), retaining 7 daily + 4 weekly dumps.

## Free-Tier Limits & Cost Notes
- **Supabase Free**: 500 MB DB, pauses after 7 days of inactivity, no automatic backups -> **Upgrade to Pro (\$25/mo) before live company operations**.
- **Railway**: Trial/Hobby plan (\$5/mo credit); watch egress and Redis memory.
- **Cloudflare R2**: 10 GB/month free storage, zero egress fees.

## Rollback Step
1. In Railway/Render, redeploy the previous known-good release from Deployments history.
2. If a migration must be reverted: `alembic downgrade -1` (verify against staging first).
3. If data corruption occurred: restore latest R2 dump using `scripts/restore_test.sh` pattern into target DB.
