import hashlib
import hmac
from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass
class PaymentResult:
    status: str  # SUCCEEDED | FAILED | TIMEOUT | RECONCILE_MISMATCH
    external_ref: str
    settled_amount_poisha: int
    message: str


class PaymentAdapter(ABC):
    @abstractmethod
    def charge(self, amount_poisha: int, idempotency_key: str, simulate: str = "success") -> PaymentResult:
        ...

    @abstractmethod
    def verify_webhook_signature(self, raw_body: bytes, signature: str, secret: str) -> bool:
        ...


class MockGatewayAdapter(PaymentAdapter):
    """Mock adapter for bKash, Nagad, Card, Shohoz, BdTickets."""

    def __init__(self, provider_name: str) -> None:
        self.provider_name = provider_name

    def charge(self, amount_poisha: int, idempotency_key: str, simulate: str = "success") -> PaymentResult:
        if simulate == "failure":
            return PaymentResult("FAILED", f"{self.provider_name}-FAIL-{idempotency_key[:8]}", 0, "Gateway declined")
        if simulate == "timeout":
            return PaymentResult("TIMEOUT", f"{self.provider_name}-TO-{idempotency_key[:8]}", 0, "Gateway timeout")
        if simulate == "wrong_amount":
            return PaymentResult(
                "RECONCILE_MISMATCH",
                f"{self.provider_name}-MM-{idempotency_key[:8]}",
                max(0, amount_poisha - 500),
                "Amount mismatch",
            )
        return PaymentResult(
            "SUCCEEDED",
            f"{self.provider_name}-OK-{idempotency_key[:8]}",
            amount_poisha,
            "Payment succeeded",
        )

    def verify_webhook_signature(self, raw_body: bytes, signature: str, secret: str) -> bool:
        expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
        return hmac.compare_digest(expected, signature)


def get_payment_adapter(provider: str) -> PaymentAdapter:
    return MockGatewayAdapter(provider.upper())
