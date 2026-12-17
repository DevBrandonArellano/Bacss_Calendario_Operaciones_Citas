"""Taxonomía de excepciones de dominio (docs/error-handling.md).

Independiente de DRF/HTTP: la capa de servicios lanza estas excepciones sin
saber a qué código HTTP se van a mapear. El mapeo vive en
`core.exception_handler`.
"""

from __future__ import annotations

from django.db.models import TextChoices

from core.error_codes import ErrorCode


class DomainError(Exception):
    """Excepción de negocio genérica. Código por defecto: `domain_error`."""

    code: str = ErrorCode.DOMAIN_ERROR
    default_message = "Ocurrió un error de negocio."

    def __init__(
        self, message: str | None = None, details: dict | None = None, *, code: ErrorCode | None = None
    ):
        self.message = message or self.default_message
        self.details = details or {}
        if code is not None:
            # Código más específico que el de la clase (p. ej. `slot_unavailable` en vez de `conflict`).
            self.code = code
        super().__init__(self.message)


class ValidationError(DomainError):
    code = ErrorCode.VALIDATION_ERROR
    default_message = "Los datos enviados no son válidos."


class PermissionDeniedError(DomainError):
    code = ErrorCode.PERMISSION_DENIED
    default_message = "No tiene permiso para realizar esta acción."


class NotFoundError(DomainError):
    code = ErrorCode.NOT_FOUND
    default_message = "El recurso solicitado no existe."


class ConflictError(DomainError):
    code = ErrorCode.CONFLICT
    default_message = "La operación entra en conflicto con el estado actual."


class RateLimitExceededError(DomainError):
    code = ErrorCode.RATE_LIMIT_EXCEEDED
    default_message = "Se excedió el límite de solicitudes."


def status_label(choices: type[TextChoices], value: str) -> str:
    """Nombre legible de un estado («Completada») en vez del código interno («completed»)."""
    try:
        return str(choices(value).label)
    except ValueError:
        return value


def invalid_transition(choices: type[TextChoices], current: str, target: str) -> ConflictError:
    """Error uniforme para un cambio de estado no permitido por la máquina de estados."""
    return ConflictError(
        f"No se puede pasar de «{status_label(choices, current)}» a «{status_label(choices, target)}».",
        details={"from": current, "to": target},
        code=ErrorCode.INVALID_STATUS_TRANSITION,
    )


def invalid_state(message: str, *, current: str) -> ConflictError:
    """La acción no está permitida en el estado actual (no es una transición, es una operación)."""
    return ConflictError(message, details={"status": current}, code=ErrorCode.INVALID_STATE)
