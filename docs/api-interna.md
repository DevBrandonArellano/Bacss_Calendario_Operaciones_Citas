# Contrato de API interna (`/api/...`)

Consumida exclusivamente por el frontend propio (React SPA) y, a futuro, apps móviles first-party. Autenticación por JWT de sesión de usuario (`djangorestframework-simplejwt`). **No** debe ser usada por terceros — para eso existe `/api/public/v1/...` (ver `docs/public-api.md`).

## Convenciones generales

- Prefijo: `/api/`. Versionado por ahora implícito (v1 única); si se rompe compatibilidad de forma relevante, se evalúa `/api/v2/` (menos estricto que la API pública, ya que el único cliente es el frontend propio desplegado junto al backend).
- Formato: JSON. Paginación estándar DRF (`page`, `page_size`, respuesta `{count, next, previous, results}`).
- Filtros y ordenamiento: `?field=value` para filtros exactos, `?ordering=field,-field2` para orden.
- Errores: formato uniforme `{code, message, details, request_id}`. `code` sale del catálogo estable `backend/core/error_codes.py` (p. ej. `slot_unavailable`, `invalid_status_transition`, `duplicate_record`); el cliente decide por `code`, nunca por `message`. Tabla completa en `docs/error-handling.md`. Una ruta `/api/.../` inexistente también responde con este formato (`endpoint_not_found`).
- Todas las rutas de negocio son **tenant-scoped implícitamente**: el usuario autenticado determina la organización; nunca se acepta `organization_id` en query params ni body para filtrar resultados.

## Rutas por recurso (core)

| Recurso | Rutas | Notas |
|---|---|---|
| Auth | `POST /api/auth/register/`, `POST /api/auth/login/`, `POST /api/auth/logout/`, `POST /api/auth/token/refresh/`, `POST /api/auth/password-reset/`, `POST /api/auth/password-reset/confirm/` | Rate limiting reforzado (ver `docs/security-strategy.md`). |
| Organización | `GET/PATCH /api/organizations/me/`, `GET/PATCH /api/organizations/me/modules/` | Solo Admin de empresa o Superadmin de plataforma. |
| Sucursales | `GET/POST /api/branches/`, `GET/PATCH/DELETE /api/branches/{id}/` | |
| Usuarios/roles | `GET /api/users/me/` (perfil y permisos efectivos del usuario en sesión; la UI solo los usa para mostrar u ocultar acciones, cada endpoint autoriza por su cuenta), `GET/POST /api/users/`, `GET/PATCH/DELETE /api/users/{id}/`, `GET /api/roles/`, `POST /api/users/{id}/roles/` | |
| Clientes | `GET/POST /api/customers/`, `GET/PATCH/DELETE /api/customers/{id}/`, `GET /api/customers/search/?q=`, `GET /api/customers/{id}/history/` | Búsqueda por nombre, documento, teléfono, email. Con varias palabras, cada una debe coincidir en algún campo («Ana Pérez» encuentra a Ana Pérez). |
| Servicios | `GET/POST /api/services/`, `GET/PATCH/DELETE /api/services/{id}/` | |
| Empleados | `GET/POST /api/employees/`, `GET/PATCH/DELETE /api/employees/{id}/`, `POST /api/employees/{id}/services/` | |
| Horarios/disponibilidad | `GET/POST /api/schedules/`, `GET/POST /api/availability-blocks/`, `GET /api/availability/?service_id=&employee_id=&branch_id=&date=` | El último endpoint expone el motor de disponibilidad (`docs/availability-engine.md`), solo lectura. |
| Citas | `GET/POST /api/appointments/`, `GET /api/appointments/{id}/`, `POST /api/appointments/{id}/{confirm,start,complete,no-show,cancel,reschedule}/`, `PATCH /api/appointments/{id}/notes/` | Creación y reprogramación pasan por el motor de reservas (`docs/booking-engine.md`). La respuesta incluye `customer_name`, `service_name`, `employee_name` y `branch_name` (solo lectura). Filtros: `appointment_date`, `__gte`, `__lte`, `status` y `status__in` (lista separada por comas), `employee`, `service`, `customer`, `branch`; `page_size` hasta 100. Reprogramar **crea la cita nueva** y deja la original en `rescheduled` (conserva historial y libera el hueco). No se edita cliente/servicio/profesional/horario de una cita existente: solo sus notas, mientras esté abierta. |
| Pagos | `GET/POST /api/payments/`, `GET /api/payments/{id}/`, `POST /api/payments/{id}/refund/` | |
| Notificaciones | `GET /api/notifications/` (`?unread=true` solo las no leídas), `POST /api/notifications/{id}/read/` | Centro de notificaciones internas. |
| Documentos | `GET/POST /api/documents/`, `GET /api/documents/{id}/download/`, `DELETE /api/documents/{id}/` | Descargas auditadas. |
| Tareas | `GET/POST /api/tasks/`, `GET/PATCH/DELETE /api/tasks/{id}/` | |
| Búsqueda global | `GET /api/search/?q=` | Filtrado por módulos activos y permisos del usuario. Misma regla de varias palabras que Clientes (`core/search.match_all_terms`). |
| Reportes | `GET /api/reports/dashboard/`, `GET /api/reports/charts/?metric=&group_by=`, `GET /api/reports/summary/`, `GET /api/reports/modules/{code}/` | Cuatro endpoints, no uno por métrica: `charts/` es paramétrico. Permisos `reports:read` y `reports:financial` (Fase 12). |
| Auditoría | `GET /api/audit-logs/?date_from=&date_to=&user=&action=&entity_type=&entity_id=&request_id=`, `GET /api/audit-logs/filters/`, `GET /api/audit-logs/export/` | Solo lectura, permiso `audit:read`. `request_id` acepta el código de soporte corto (8 caracteres). `filters/` devuelve tipos, acciones y usuarios presentes en la propia empresa. `export/` devuelve un CSV (máx. 10.000 filas) y **queda auditado**. Detalle en `docs/logging.md`. |

## Rutas por módulo (solo si el módulo está activo para la organización)

| Módulo | Prefijo | Recursos principales |
|---|---|---|
| Taller de motos | `/api/modules/moto/` | `motorcycles/`, `motorcycles/{id}/history/`, `work-orders/`, `work-orders/{id}/transition/`, `work-orders/{id}/items/` |
| Laboratorio | `/api/modules/laboratory/` | `patients/`, `lab-orders/`, `lab-tests/`, `samples/`, `lab-results/`, `lab-tests/{id}/validate/` |
| Tienda | `/api/modules/store/` | `products/`, `product-variants/`, `inventory/`, `launches/`, `orders/` |
| Legal | `/api/modules/legal/` | `cases/`, `cases/{id}/events/`, `cases/{id}/hearings/`, `cases/{id}/tasks/` |
| Odontología | `/api/modules/dental/` | `GET/POST records/`, `GET records/{id}/`, `PATCH records/{id}/profile/` |

**Odontología, en detalle:**
- **Permisos:** `dental_records:read` para leer y `dental_records:write` para abrir y editar. Solo el rol profesional los tiene; recepción y administración reciben `403`.
- **Listado** (`?search=` por número de HC, nombre o cédula; `?ordering=`): devuelve solo datos administrativos, nunca datos clínicos.
- **Detalle:** incluye el perfil clínico, y cada lectura queda en `AuditLog` sin copiar el contenido clínico.
- **Abrir expediente** (`POST records/`): recibe `customer`, `branch` (opcional) y `profile`. Si el cliente ya tiene expediente, responde `409`.
- **Editar el perfil** (`PATCH records/{id}/profile/`): parcial. La auditoría registra qué campos cambiaron, nunca su contenido.
- **Documentos:** se adjuntan con `/api/documents/` y `owner_type=dental_record`.

Si un módulo no está activo para la organización del usuario, las rutas bajo su prefijo devuelven `404` (no `403`, para no filtrar la existencia del módulo a quien no lo tiene).

## Convenciones de escritura

- `POST`/`PATCH` validan con serializers DRF; toda regla de negocio (disponibilidad, transición de estado válida, cálculo de totales) vive en la capa de servicios/casos de uso, nunca en el serializer.
- Las transiciones de estado (cita, orden, caso, muestra, pedido) se exponen como acciones explícitas (`/confirm/`, `/cancel/`, `/reschedule/`) en vez de permitir `PATCH` arbitrario del campo `status`, para poder validar la transición y auditar el motivo.
