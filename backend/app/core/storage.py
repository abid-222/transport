import uuid
from dataclasses import dataclass
import boto3
from botocore.client import Config as BotoConfig

from app.core.config import get_settings

ALLOWED_MIME_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "application/pdf": ".pdf",
}

MAGIC_HEADERS = {
    b"\xff\xd8\xff": "image/jpeg",
    b"\x89PNG\r\n\x1a\n": "image/png",
    b"%PDF-": "application/pdf",
}


def detect_mime_type(data: bytes, declared_mime: str | None = None) -> str | None:
    """Verify file type via magic bytes on server; never trust client filename/header alone."""
    for sig, mime in MAGIC_HEADERS.items():
        if data.startswith(sig):
            return mime
    if declared_mime in ALLOWED_MIME_TYPES and len(data) > 0:
        return None
    return None


@dataclass
class StoredObject:
    key: str
    mime_type: str
    size_bytes: int


class S3StorageService:
    """S3-compatible private file storage (MinIO locally, Supabase Storage in prod)."""

    def __init__(self) -> None:
        self.settings = get_settings()
        self._in_memory_store: dict[str, bytes] = {}

    def _client(self):
        return boto3.client(
            "s3",
            endpoint_url=self.settings.S3_ENDPOINT_URL,
            aws_access_key_id=self.settings.S3_ACCESS_KEY,
            aws_secret_access_key=self.settings.S3_SECRET_KEY,
            region_name=self.settings.S3_REGION,
            config=BotoConfig(
                signature_version="s3v4",
                s3={"addressing_style": "path" if self.settings.S3_FORCE_PATH_STYLE else "auto"},
            ),
        )

    def validate_and_build_key(self, data: bytes, folder: str = "uploads") -> tuple[str, str]:
        if len(data) == 0:
            raise ValueError("Empty file is not allowed")
        if len(data) > self.settings.MAX_UPLOAD_BYTES:
            raise ValueError("File exceeds 5 MB limit")
        mime = detect_mime_type(data)
        if not mime or mime not in ALLOWED_MIME_TYPES:
            raise ValueError("Only JPG, PNG, and PDF files are allowed")
        ext = ALLOWED_MIME_TYPES[mime]
        key = f"{folder}/{uuid.uuid4().hex}{ext}"
        return key, mime

    def upload_bytes(self, data: bytes, folder: str = "uploads") -> StoredObject:
        key, mime = self.validate_and_build_key(data, folder)
        if self.settings.APP_ENV == "test":
            self._in_memory_store[key] = data
            return StoredObject(key=key, mime_type=mime, size_bytes=len(data))
        client = self._client()
        if self.settings.S3_AUTO_CREATE_BUCKET:
            try:
                client.head_bucket(Bucket=self.settings.S3_BUCKET)
            except Exception:
                client.create_bucket(Bucket=self.settings.S3_BUCKET)
        client.put_object(
            Bucket=self.settings.S3_BUCKET,
            Key=key,
            Body=data,
            ContentType=mime,
        )
        return StoredObject(key=key, mime_type=mime, size_bytes=len(data))

    def presign_get_url(self, key: str, expires_seconds: int = 300) -> str:
        if self.settings.APP_ENV == "test":
            return f"https://mock-s3.local/{self.settings.S3_BUCKET}/{key}?expires={expires_seconds}"
        client = self._client()
        return client.generate_presigned_url(
            "get_object",
            Params={"Bucket": self.settings.S3_BUCKET, "Key": key},
            ExpiresIn=expires_seconds,
        )
