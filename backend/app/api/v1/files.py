import uuid
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.storage import S3StorageService
from app.models.auth import UploadedFile, User

router = APIRouter(prefix="/files", tags=["files"])
storage_service = S3StorageService()


@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_file(
    file: UploadFile = File(...),
    folder: str = "uploads",
    actor: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    data = await file.read()
    try:
        stored = storage_service.upload_bytes(data, folder=folder)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    record = UploadedFile(
        storage_key=stored.key,
        original_name=file.filename or "upload",
        mime_type=stored.mime_type,
        size_bytes=stored.size_bytes,
        uploaded_by=actor.id,
    )
    db.add(record)
    await db.commit()
    return {
        "id": str(record.id),
        "storage_key": record.storage_key,
        "mime_type": record.mime_type,
        "size_bytes": record.size_bytes,
    }


@router.get("/{file_id}/url")
async def get_signed_file_url(
    file_id: uuid.UUID,
    _: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    record = (await db.execute(select(UploadedFile).where(UploadedFile.id == file_id))).scalar_one_or_none()
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found")
    url = storage_service.presign_get_url(record.storage_key, expires_seconds=300)
    return {"url": url, "expires_in": 300}
