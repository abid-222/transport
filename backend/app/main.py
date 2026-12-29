from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import admin, auth, bookings, dashboard, field_ops, files, fleet, incidents_support, master, payments_refunds, schedules, workshop_accounts, ws
from app.core.config import get_settings

settings = get_settings()

app = FastAPI(
    title=settings.APP_NAME,
    version="0.1.0",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api/v1")
app.include_router(admin.router, prefix="/api/v1")
app.include_router(files.router, prefix="/api/v1")
app.include_router(master.router, prefix="/api/v1")
app.include_router(fleet.router, prefix="/api/v1")
app.include_router(schedules.router, prefix="/api/v1")
app.include_router(bookings.router, prefix="/api/v1")
app.include_router(payments_refunds.router, prefix="/api/v1")
app.include_router(field_ops.router, prefix="/api/v1")
app.include_router(incidents_support.router, prefix="/api/v1")
app.include_router(workshop_accounts.router, prefix="/api/v1")
app.include_router(dashboard.router, prefix="/api/v1")
app.include_router(ws.router, prefix="/api/v1")


@app.get("/health")
async def health():
    return {"status": "ok", "app": settings.APP_NAME}
