import base64
import json
from functools import lru_cache
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey, Ed25519PublicKey
from cryptography.hazmat.primitives import serialization

from app.core.config import get_settings


@lru_cache
def _get_keypair() -> tuple[Ed25519PrivateKey, Ed25519PublicKey]:
    settings = get_settings()
    if settings.QR_ED25519_PRIVATE_KEY:
        raw = base64.b64decode(settings.QR_ED25519_PRIVATE_KEY)
        priv = Ed25519PrivateKey.from_private_bytes(raw[:32])
        return priv, priv.public_key()
    priv = Ed25519PrivateKey.generate()
    return priv, priv.public_key()


def get_public_key_b64() -> str:
    _, pub = _get_keypair()
    raw = pub.public_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PublicFormat.Raw,
    )
    return base64.b64encode(raw).decode("ascii")


def sign_ticket_payload(payload: dict) -> str:
    priv, _ = _get_keypair()
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    sig = priv.sign(canonical)
    return base64.b64encode(sig).decode("ascii")


def verify_ticket_signature(payload: dict, signature_b64: str, public_key_b64: str | None = None) -> bool:
    try:
        if public_key_b64:
            pub = Ed25519PublicKey.from_public_bytes(base64.b64decode(public_key_b64))
        else:
            _, pub = _get_keypair()
        canonical = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
        pub.verify(base64.b64decode(signature_b64), canonical)
        return True
    except Exception:
        return False
