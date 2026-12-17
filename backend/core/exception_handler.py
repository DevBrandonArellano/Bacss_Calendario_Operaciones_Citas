"""Exception handler global de DRF (docs/error-handling.md).

Devuelve siempre el mismo formato de error:
    {"code": ..., "message": ..., "details": ..., "request_id": ...}
`code` sale del catálogo `core.error_codes`, `message` es texto en español apto
para mostrar al usuario, y nunca se filtran stack traces, nombres de tablas o
constraints ni datos internos al cliente.
"""

from __future__ import annotations

import logging

from django.db import IntegrityError
from django.db.models import ProtectedError, RestrictedError
from django.http import Http404, JsonResponse
from rest_framework import exceptions as drf_exceptions
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_default_handler
from rest_framework_simplejwt.exceptions import InvalidToken

from core import exceptions as domain_exceptions
from core.context import get_correlation_id
from core.error_codes import ERROR_CATALOG, ErrorCode

logger = logging.getLogger("app")

# Código SQLSTATE de PostgreSQL para violación de unicidad.
_PG_UNIQUE_VIOLATION = "23505"

_REFERENCED_RECORD_MESSAGE = (
    "No se puede eliminar porque tiene registros asociados (por ejemplo, citas). "
    "Puedes desactivarlo para que deje de usarse y conservar su historial."
)
_DUPLICATE_RECORD_MESSAGE = (
    "Ya existe un registro con esos datos (por ejemplo, el mismo código o SKU). Revisa los valores únicos."
)
_UNEXPECTED_MESSAGE = "Ocurrió un error inesperado. Contacte a soporte con el request_id."

# Excepciones de DRF → código del catálogo y mensaje para el usuario (None = usar el de DRF).
# El orden importa: InvalidToken es subclase de AuthenticationFailed.
_DRF_EXCEPTIONS: tuple[tuple[type[Exception], ErrorCode, str | None], ...] = (
    (InvalidToken, ErrorCode.TOKEN_INVALID, "Tu sesión expiró o no es válida. Inicia sesión de nuevo."),
    (drf_exceptions.NotAuthenticated, ErrorCode.NOT_AUTHENTICATED, "Inicia sesión para continuar."),
    (drf_exceptions.AuthenticationFailed, ErrorCode.AUTHENTICATION_FAILED, None),
    (
        drf_exceptions.PermissionDenied,
        ErrorCode.PERMISSION_DENIED,
        "No tienes permiso para realizar esta acción.",
    ),
    (drf_exceptions.ValidationError, ErrorCode.VALIDATION_ERROR, None),
    (
        drf_exceptions.ParseError,
        ErrorCode.MALFORMED_REQUEST,
        "No se pudo leer la solicitud (formato inválido).",
    ),
    (drf_exceptions.UnsupportedMediaType, ErrorCode.UNSUPPORTED_MEDIA_TYPE, None),
    (drf_exceptions.MethodNotAllowed, ErrorCode.METHOD_NOT_ALLOWED, None),
    (drf_exceptions.NotFound, ErrorCode.NOT_FOUND, None),
    (drf_exceptions.Throttled, ErrorCode.RATE_LIMIT_EXCEEDED, None),
)


def error_body(code: ErrorCode | str, message: str, details: dict | None = None) -> dict:
    return {
        "code": str(code),
        "message": message,
        "details": details or {},
        "request_id": get_correlation_id(),
    }


def _http_status_for(code: str, fallback: int) -> int:
    try:
        return ERROR_CATALOG[ErrorCode(code)].http_status
    except ValueError:
        return fallback


def _log(level: int, message: str, code: str, **kwargs) -> None:
    severity = "error" if level >= logging.ERROR else "warning"
    logger.log(
        level,
        message,
        extra={"event": f"error.{code}", "severity": severity, "request_id": get_correlation_id()},
        **kwargs,
    )


def domain_exception_handler(exc, context):
    if isinstance(exc, domain_exceptions.DomainError):
        _log(logging.WARNING, exc.message, exc.code)
        return Response(
            error_body(exc.code, exc.message, exc.details),
            status=_http_status_for(exc.code, status.HTTP_422_UNPROCESSABLE_ENTITY),
        )

    if isinstance(exc, ProtectedError | RestrictedError):
        _log(logging.WARNING, "Intento de eliminar un registro referenciado", ErrorCode.RECORD_IN_USE)
        return Response(
            error_body(ErrorCode.RECORD_IN_USE, _REFERENCED_RECORD_MESSAGE), status=status.HTTP_409_CONFLICT
        )

    if isinstance(exc, IntegrityError) and _is_unique_violation(exc):
        # Carrera o validación faltante en el serializer: es un conflicto del usuario, no un bug.
        _log(logging.WARNING, "Violación de unicidad", ErrorCode.DUPLICATE_RECORD)
        return Response(
            error_body(ErrorCode.DUPLICATE_RECORD, _DUPLICATE_RECORD_MESSAGE), status=status.HTTP_409_CONFLICT
        )

    if isinstance(exc, Http404):
        return Response(
            error_body(ErrorCode.NOT_FOUND, domain_exceptions.NotFoundError.default_message),
            status=status.HTTP_404_NOT_FOUND,
        )

    response = drf_default_handler(exc, context)
    if response is not None:
        code, message, details = _translate_drf_exception(exc, response.data)
        _log(logging.WARNING, message, code)
        # Se conservan las cabeceras de DRF (Retry-After, WWW-Authenticate, Allow).
        headers = dict(response.items())
        headers.pop("Content-Type", None)
        return Response(error_body(code, message, details), status=response.status_code, headers=headers)

    _log(logging.ERROR, "Excepción no manejada", ErrorCode.INTERNAL_ERROR, exc_info=True)
    return Response(
        error_body(ErrorCode.INTERNAL_ERROR, _UNEXPECTED_MESSAGE),
        status=status.HTTP_500_INTERNAL_SERVER_ERROR,
    )


def _is_unique_violation(exc: IntegrityError) -> bool:
    cause = exc.__cause__
    return _PG_UNIQUE_VIOLATION in (getattr(cause, "sqlstate", None), getattr(cause, "pgcode", None))


def _translate_drf_exception(exc: Exception, data) -> tuple[ErrorCode, str, dict]:
    code, message = ErrorCode.REQUEST_ERROR, None
    for exc_type, mapped_code, mapped_message in _DRF_EXCEPTIONS:
        if isinstance(exc, exc_type):
            code, message = mapped_code, mapped_message
            break

    if code == ErrorCode.VALIDATION_ERROR:
        details = data if isinstance(data, dict) else {"non_field_errors": data}
        return code, _first_validation_message(details), details
    if code == ErrorCode.RATE_LIMIT_EXCEEDED:
        wait = max(int(getattr(exc, "wait", None) or 1), 1)
        return (
            code,
            f"Demasiados intentos. Espera {wait} segundos e inténtalo de nuevo.",
            {"retry_after": wait},
        )
    # Para el resto, `details` no aporta nada al usuario y puede traer jerga interna (p. ej. de simplejwt).
    return code, message or _plain_detail(exc), {}


def _first_validation_message(details: dict) -> str:
    for field, errors in details.items():
        first = errors[0] if isinstance(errors, list) and errors else errors
        if isinstance(first, dict):
            return _first_validation_message(first)
        if field in ("non_field_errors", "detail"):
            return str(first)
        return f"{field}: {first}"
    return "Los datos enviados no son válidos."


def _plain_detail(exc: Exception) -> str:
    detail = getattr(exc, "detail", None)
    return str(detail) if isinstance(detail, str) else "La solicitud no pudo procesarse."


def api_endpoint_not_found(request, *args, **kwargs):
    """Ruta /api/... inexistente: mismo formato JSON que el resto en vez de la página HTML de Django."""
    return JsonResponse(
        error_body(ErrorCode.ENDPOINT_NOT_FOUND, "La ruta solicitada no existe en la API."),
        status=status.HTTP_404_NOT_FOUND,
    )
