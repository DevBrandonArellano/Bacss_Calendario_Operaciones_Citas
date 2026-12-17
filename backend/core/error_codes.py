"""Catálogo único de códigos de error de la API (docs/error-handling.md).

El `code` de una respuesta de error es un contrato estable: el frontend y los
integradores deciden qué hacer a partir de él, sin leer el `message` (que es
texto para personas y puede cambiar). Agregar un código es compatible; cambiar
o quitar uno existente rompe clientes.
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum


class ErrorCode(StrEnum):
    # 400 — la solicitud tiene un problema que el cliente puede corregir
    VALIDATION_ERROR = "validation_error"
    MALFORMED_REQUEST = "malformed_request"
    REQUEST_ERROR = "request_error"
    # 401 — identidad
    NOT_AUTHENTICATED = "not_authenticated"
    AUTHENTICATION_FAILED = "authentication_failed"
    TOKEN_INVALID = "token_invalid"
    # 403 / 404 / 405 / 415
    PERMISSION_DENIED = "permission_denied"
    NOT_FOUND = "not_found"
    ENDPOINT_NOT_FOUND = "endpoint_not_found"
    METHOD_NOT_ALLOWED = "method_not_allowed"
    UNSUPPORTED_MEDIA_TYPE = "unsupported_media_type"
    # 409 — choca con el estado actual de los datos
    CONFLICT = "conflict"
    DUPLICATE_RECORD = "duplicate_record"
    RECORD_IN_USE = "record_in_use"
    SLOT_UNAVAILABLE = "slot_unavailable"
    INVALID_STATUS_TRANSITION = "invalid_status_transition"
    INVALID_STATE = "invalid_state"
    INSUFFICIENT_STOCK = "insufficient_stock"
    # 422 / 429 / 500
    DOMAIN_ERROR = "domain_error"
    RATE_LIMIT_EXCEEDED = "rate_limit_exceeded"
    INTERNAL_ERROR = "internal_error"


@dataclass(frozen=True)
class ErrorCodeInfo:
    http_status: int
    description: str


ERROR_CATALOG: dict[ErrorCode, ErrorCodeInfo] = {
    ErrorCode.VALIDATION_ERROR: ErrorCodeInfo(400, "Datos inválidos; `details` trae los errores por campo."),
    ErrorCode.MALFORMED_REQUEST: ErrorCodeInfo(400, "El cuerpo no se pudo leer (JSON mal formado)."),
    ErrorCode.REQUEST_ERROR: ErrorCodeInfo(400, "Solicitud rechazada por un motivo no clasificado."),
    ErrorCode.NOT_AUTHENTICATED: ErrorCodeInfo(401, "Falta iniciar sesión (no se enviaron credenciales)."),
    ErrorCode.AUTHENTICATION_FAILED: ErrorCodeInfo(401, "Credenciales incorrectas o cuenta inactiva."),
    ErrorCode.TOKEN_INVALID: ErrorCodeInfo(
        401, "El token de sesión expiró o no es válido; renovar o reingresar."
    ),
    ErrorCode.PERMISSION_DENIED: ErrorCodeInfo(403, "El usuario no tiene permiso para esta acción."),
    ErrorCode.NOT_FOUND: ErrorCodeInfo(404, "El registro no existe o pertenece a otra empresa."),
    ErrorCode.ENDPOINT_NOT_FOUND: ErrorCodeInfo(404, "La ruta de la API no existe."),
    ErrorCode.METHOD_NOT_ALLOWED: ErrorCodeInfo(405, "La ruta existe pero no admite ese método HTTP."),
    ErrorCode.UNSUPPORTED_MEDIA_TYPE: ErrorCodeInfo(415, "Formato de contenido no soportado."),
    ErrorCode.CONFLICT: ErrorCodeInfo(409, "Conflicto genérico con el estado actual."),
    ErrorCode.DUPLICATE_RECORD: ErrorCodeInfo(
        409, "Ya existe un registro con esos datos únicos (código, SKU…)."
    ),
    ErrorCode.RECORD_IN_USE: ErrorCodeInfo(
        409, "No se puede eliminar: otros registros lo usan; desactivarlo."
    ),
    ErrorCode.SLOT_UNAVAILABLE: ErrorCodeInfo(409, "El horario ya no está libre (otra reserva lo tomó)."),
    ErrorCode.INVALID_STATUS_TRANSITION: ErrorCodeInfo(
        409, "Cambio de estado no permitido; `details` trae `from` y `to`."
    ),
    ErrorCode.INVALID_STATE: ErrorCodeInfo(409, "La acción no se permite en el estado actual del registro."),
    ErrorCode.INSUFFICIENT_STOCK: ErrorCodeInfo(
        409, "No hay stock suficiente; `details` trae disponible y pedido."
    ),
    ErrorCode.DOMAIN_ERROR: ErrorCodeInfo(422, "Regla de negocio incumplida no clasificada."),
    ErrorCode.RATE_LIMIT_EXCEEDED: ErrorCodeInfo(
        429, "Demasiadas solicitudes; reintentar tras `details.retry_after` segundos."
    ),
    ErrorCode.INTERNAL_ERROR: ErrorCodeInfo(500, "Fallo inesperado; reportar el `request_id` a soporte."),
}
