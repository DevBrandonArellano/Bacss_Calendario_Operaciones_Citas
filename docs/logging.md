# Estándar de logging — RFC 5424

## Niveles de severidad

Mapeo del logging de la aplicación a los 8 niveles RFC 5424:

| Nivel | Código | Uso en la plataforma |
|---|---|---|
| `emergency` | 0 | Sistema completamente inoperante (no se espera uso frecuente en esta plataforma) |
| `alert` | 1 | Requiere acción inmediata (p. ej. base de datos inaccesible) |
| `critical` | 2 | Falla crítica de un componente (p. ej. fallo del motor de reservas que impide crear citas) |
| `error` | 3 | Excepción no esperada, capturada por el exception handler global |
| `warning` | 4 | Situación anómala pero manejada (p. ej. reintento de webhook, rate limit alcanzado) |
| `notice` | 5 | Evento de negocio significativo pero normal (p. ej. cita cancelada, pago reembolsado) |
| `info` | 6 | Operación normal relevante (p. ej. cita creada, usuario autenticado) |
| `debug` | 7 | Detalle técnico solo para desarrollo, deshabilitado por defecto en producción |

## Formato

Todo log es JSON estructurado, un objeto por línea. Campos mínimos obligatorios:

```json
{
  "timestamp": "2026-08-14T15:32:10.123Z",
  "severity": "info",
  "service": "backend-api",
  "organization_id": "uuid-o-null",
  "user_id": "uuid-o-null",
  "request_id": "uuid-correlation-id",
  "event": "appointment.created",
  "data": { "appointment_id": "...", "employee_id": "..." }
}
```

- `timestamp`: ISO-8601 con milisegundos, UTC.
- `severity`: uno de los 8 niveles RFC 5424.
- `service`: nombre del proceso/servicio que emite el log (`backend-api`, `celery-worker`, `celery-beat`).
- `organization_id` / `user_id`: `null` cuando no aplique (p. ej. antes de autenticar, o eventos de plataforma).
- `request_id` (correlation-id): generado por middleware al inicio de cada request HTTP; propagado a las tareas Celery que esa request dispare, para poder rastrear un flujo completo (request → tarea asíncrona) con un solo identificador.
- `event`: nombre de evento en formato `dominio.accion` (reutiliza, cuando aplica, el mismo catálogo del bus de eventos de dominio de Fase 6).
- `data`: objeto con detalles estructurados relevantes al evento.

Para requests de la API pública se agregan además `client_id`/`key_id` de la credencial de integración.

## Qué NO se registra nunca

- Contraseñas en claro o hasheadas.
- Tokens de acceso/refresh completos (a lo sumo un prefijo/hash para correlación).
- PII innecesaria para el evento (documentos de identidad completos, direcciones) salvo que el propio evento lo requiera y esté justificado.
- Resultados clínicos (`LabResult`) ni contenido de casos legales en claro — se registra el `id` de la entidad y la acción, nunca el contenido sensible.
- Números de tarjeta u otra información de pago sensible.

## Canal de auditoría separado

`AuditLog` (ver `docs/erd.md`) es un canal distinto al logging operacional: es inmutable (sin `UPDATE`/`DELETE` desde la aplicación), vive en base de datos (no solo en archivos de log rotables), y registra específicamente acciones sensibles con quién, qué, cuándo y `correlation_id` para poder cruzarlo con los logs operacionales si hace falta investigar un incidente.

### Qué queda auditado

| Origen | Acciones | Detalle guardado en `changes` |
|---|---|---|
| Sesión | `login`, `login_failed`, `logout`; restablecer contraseña como `update` | Intento fallido: solo el email intentado, **nunca la contraseña**. Si el email es de una cuenta real, el evento va a la auditoría de su empresa; si no, queda como evento de plataforma (`organization` nula) |
| CRUD de configuración y catálogos (`apps/audit/mixins.py` → `AuditedModelMixin`): sucursales, clientes, servicios, profesionales, horarios, bloqueos, usuarios, empresa, pacientes, motos, productos, variantes, inventario, lanzamientos, casos legales (edición), audiencias y tareas de caso | `create`, `update`, `delete`; `permission_change` si cambian `roles` o `is_active` | Alta: `{campo: {to}}`. Cambio: `{campo: {from, to}}`, solo los campos que realmente cambiaron (guardar sin cambios no genera registro). Baja: nombre legible del registro |
| Casos de uso con auditoría propia | citas (transiciones, notas), pagos, órdenes de trabajo, pruebas y resultados de laboratorio (incluida la **lectura**), pedidos de tienda, casos legales, documentos (alta y descarga) | Según el caso de uso |
| Auditoría | `export` | Filtros aplicados y filas exportadas |

Reglas de `apps/audit/tracking.py`:
- Nunca se guardan campos sensibles: contraseñas, tokens, secretos, hashes y claves de API.
- Cada valor se recorta a 200 caracteres.
- Las relaciones se guardan por su nombre legible.
- Cada entrada guarda `entity_label`, el nombre del registro en ese momento, para que siga siendo legible aunque luego se renombre o elimine.
- Una baja rechazada (registro en uso, 409) **no** se registra como eliminación.

### Consulta y exportación (`audit:read`)

- **Pantalla `/auditoria`** (menú Configuración, visible solo con `audit:read`). Filtros: fechas, usuario, acción, tipo de registro y **código de soporte**. El código de soporte son los 8 caracteres que el usuario ve en un error inesperado (`docs/error-handling.md`) y lleva a lo que ocurrió en esa petición. También acepta `?request_id=` en la URL.
- **API:**
  - `GET /api/audit-logs/?date_from=&date_to=&user=&action=&entity_type=&entity_id=&request_id=` (paginado). Un filtro inválido devuelve 400 `validation_error`.
  - `GET /api/audit-logs/filters/`: tipos de registro, acciones y usuarios presentes, solo de la propia empresa.
  - `GET /api/audit-logs/export/`: CSV en UTF-8 con BOM (abre bien en Excel), con los mismos filtros y un máximo de 10.000 filas. Protegido contra inyección de fórmulas: una celda que empieza por `=`, `+`, `-` o `@` se prefija con `'`. **La exportación también queda auditada.**
- **Aislamiento:** `AuditLog.objects` filtra por la empresa del contexto, así que nadie ve la auditoría de otra empresa (cubierto por tests).
- **Inmutabilidad:** sin `update`/`delete` desde la aplicación (modelo y queryset lanzan `PermissionError`). No hay pantalla ni endpoint para editar o borrar.
- **IP de origen:** se usa `REMOTE_ADDR`. En producción detrás de Nginx hay que propagar la IP real (`X-Forwarded-For` desde un proxy de confianza); si no, se registra la del proxy (pendiente de Fase 14).
- **Retención:** los registros se conservan indefinidamente. La política de retención o archivado es una decisión del negocio pendiente (Fase 14, junto con backups).
