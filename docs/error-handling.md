# Estándar de manejo de errores

## Taxonomía de excepciones de dominio

Definidas en `backend/core/exceptions.py`, independientes de DRF (la capa de servicios no debe conocer HTTP). Cada clase tiene un código por defecto; quien lanza el error puede dar uno **más específico** del catálogo (`ConflictError(..., code=ErrorCode.SLOT_UNAVAILABLE)`):

| Excepción | Significado | HTTP mapeado |
|---|---|---|
| `ValidationError` (dominio) | Datos de entrada inválidos según reglas de negocio (no solo de tipo/formato) | 400 |
| `PermissionDeniedError` | El usuario autenticado no tiene permiso para la acción | 403 |
| `NotFoundError` | La entidad no existe (o no pertenece al tenant del usuario, ver nota) | 404 |
| `ConflictError` | Conflicto de estado (doble reserva, transición de estado inválida, idempotencia violada) | 409 |
| `RateLimitExceededError` | Se excedió el límite de requests/cuota | 429 |
| `DomainError` (base) | Error de negocio genérico no cubierto por las anteriores | 422 |

**Nota de seguridad:** un recurso que existe pero pertenece a otra organización se trata como `NotFoundError` (404), nunca como `PermissionDeniedError` (403) — así no se filtra a un usuario que el recurso existe en otro tenant.

## Exception handler global (DRF)

Un `exception_handler` custom, registrado en `REST_FRAMEWORK.EXCEPTION_HANDLER`, intercepta toda excepción no capturada por la vista y:

1. Mapea excepciones de dominio a su código HTTP (tabla anterior).
2. Devuelve siempre el mismo formato de respuesta:

```json
{
  "code": "slot_unavailable",
  "message": "El horario seleccionado ya no está disponible.",
  "details": { "employee_id": "...", "requested_start": "..." },
  "request_id": "uuid-correlation-id"
}
```

3. Registra el error con la severidad correcta (`docs/logging.md`): errores de negocio esperados (`ValidationError`, `ConflictError`, etc.) como `notice`/`warning`; excepciones no anticipadas (bugs) como `error`; fallas que comprometen disponibilidad del sistema como `critical`.
4. **Nunca** filtra stack traces, nombres de tabla/columna, ni datos sensibles al cliente — esos detalles solo van al log interno, no a `details` de la respuesta.

## Reglas generales

- Falla rápido y explícito: nunca `except: pass` ni captura silenciosa de excepciones esperables.
- Un error esperado (usuario mandó datos inválidos, intentó una transición de estado no permitida) se maneja con la taxonomía de arriba, no se oculta.
- Un error inesperado (bug, dependencia caída) se registra como `error`/`critical`, se devuelve como `500` genérico sin detalle interno, y dispara alerta (hook a Sentry, Fase 14).
- Todo `request_id` de la respuesta de error corresponde al `correlation_id` del log — permite al soporte pedirle al usuario/tercero el `request_id` y encontrar el log exacto.

## Catálogo de códigos de error (contrato estable)

Fuente única: `backend/core/error_codes.py` (`ErrorCode` + `ERROR_CATALOG`); un test exige que cada código tenga descripción y estado HTTP. El frontend y los integradores **deciden por `code`**, nunca por `message` (texto para personas, puede cambiar). Agregar un código es compatible; renombrar o quitar uno rompe clientes y requiere nueva versión de la API pública.

| `code` | HTTP | Cuándo | `details` |
|---|---|---|---|
| `validation_error` | 400 | Datos inválidos. `message` = primer error («campo: motivo») | errores por campo, formato DRF |
| `malformed_request` | 400 | Cuerpo ilegible (JSON mal formado) | — |
| `request_error` | 400 | Rechazo no clasificado | — |
| `not_authenticated` | 401 | No se enviaron credenciales | — |
| `authentication_failed` | 401 | Credenciales incorrectas o cuenta inactiva | — |
| `token_invalid` | 401 | Token expirado o inválido: renovar con refresh o reingresar | — |
| `permission_denied` | 403 | El rol no tiene el permiso | — |
| `not_found` | 404 | No existe **o es de otra empresa** (nunca 403, ver nota) | — |
| `endpoint_not_found` | 404 | Ruta `/api/.../` inexistente (antes devolvía HTML) | — |
| `method_not_allowed` | 405 | Método HTTP no admitido | — |
| `unsupported_media_type` | 415 | Content-Type no soportado | — |
| `conflict` | 409 | Conflicto genérico | variable |
| `duplicate_record` | 409 | Violación de unicidad en BD, p. ej. SKU repetido (antes 500) | — (no se filtra el constraint) |
| `record_in_use` | 409 | Borrar algo referenciado (FK `PROTECT`); sugerir desactivar | — |
| `slot_unavailable` | 409 | El horario ya no está libre (doble reserva o carrera) | `employee_id`, `start_time` |
| `invalid_status_transition` | 409 | Cambio de estado no permitido. Mensaje con nombres legibles: «No se puede pasar de «Completada» a «Confirmada».» | `from`, `to` (códigos internos) |
| `invalid_state` | 409 | La acción no se permite en el estado actual (reprogramar una cita cerrada, reembolsar un pago no pagado, registrar muestra fuera de turno…) | `status` |
| `insufficient_stock` | 409 | Stock insuficiente al crear un pedido | `sku`, `available`, `requested` |
| `domain_error` | 422 | Regla de negocio no clasificada | variable |
| `rate_limit_exceeded` | 429 | Demasiadas solicitudes. Mensaje con la espera; cabecera `Retry-After` | `retry_after` (segundos) |
| `internal_error` | 500 | Fallo inesperado (bug): se registra como `error` con stack solo en el log | — |

Los helpers `invalid_transition(Choices, actual, destino)`, `invalid_state(mensaje, current=...)` y `status_label(Choices, valor)` de `core/exceptions.py` mantienen el formato igual en citas, órdenes, pruebas, casos, pedidos y pagos.

## Manejo en el frontend

`frontend/src/lib/errors.ts` es el único punto que traduce errores a texto:

| Situación | Qué ve el usuario |
|---|---|
| Error del backend con formato uniforme | Su `message` (ya en español) |
| `internal_error` (500) | «Ocurrió un error inesperado. Si se repite, comparte este código con soporte: 0804F8AC.»; el código son los 8 primeros caracteres del `request_id`, así soporte encuentra el log exacto |
| Sin respuesta (sin internet, servidor apagado) | «No hay conexión con el servidor…» (`code` interno `network_error`) |
| 5xx sin formato uniforme (proxy o Nginx caído) | «El servicio no está disponible en este momento…» |
| Pantalla que no pudo cargar (`ResourceView`) | La causa real: sin permiso, sin conexión o código de soporte; ya no siempre «comprueba tu conexión» |
| Error de programación al pintar una pantalla | `ErrorBoundary` dentro del layout: aviso con «Reintentar» y «Recargar la página»; el menú sigue funcionando y al navegar se descarta el error. El detalle técnico solo va a la consola del navegador |

Helpers: `errorMessage(error, fallback)`, `describeLoadError(error)`, `errorCode(error)`, `supportCode(error)`, `isNetworkError`, `isForbidden`, `isConflict`.

## Cómo diagnosticar un error reportado por un usuario

1. El usuario da el código de soporte (p. ej. `0804F8AC`).
2. Buscar en los logs JSON el `request_id` que empieza por esos caracteres (sin guiones): `docker compose logs backend | grep -i '"request_id": "0804f8ac'`.
3. El evento `error.internal_error` trae el stack completo; las acciones sensibles de esa petición están en `AuditLog` con el mismo `correlation_id`.
