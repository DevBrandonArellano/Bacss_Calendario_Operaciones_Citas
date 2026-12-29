from __future__ import annotations

from core import exceptions as domain_exceptions

PUBLIC_API_SCOPES: list[str] = [
    "customers:read",
    "customers:write",
    "services:read",
    "availability:read",
    "appointments:read",
    "appointments:write",
    "payments:read",
    "payments:write",
    "webhooks:manage",
]


def validate_scopes(scopes: list[str]) -> None:
    invalid = sorted(set(scopes) - set(PUBLIC_API_SCOPES))
    if invalid:
        raise domain_exceptions.ValidationError(
            "Uno o más scopes no existen en el catálogo público.",
            details={"invalid_scopes": invalid, "valid_scopes": PUBLIC_API_SCOPES},
        )
