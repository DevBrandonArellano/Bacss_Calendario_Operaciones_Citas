# SoA técnico — ISO/IEC 27001 (Anexo A, controles técnicos aplicables)

La certificación ISO 27001 es organizacional; este documento mapea qué controles técnicos del Anexo A soporta o soportará el software, como insumo para esa certificación futura. Se actualiza en cada fase que implemente o afecte un control.

| Control (Anexo A) | Aplicable | Cómo lo soporta el software | Estado |
|---|---|---|---|
| A.5.15 Control de acceso | Sí | RBAC por rol (`docs/auth-rbac.md`), mínimo privilegio, revisión de permisos por endpoint | Diseñado (Fase 1); implementación Fase 2+ |
| A.5.16 Gestión de identidad | Sí | Modelo de usuario único por email, ciclo de vida (alta/baja/desactivación) gestionado por Admin de empresa | Fase 2 |
| A.5.17 Información de autenticación | Sí | Hashing de contraseñas, política de expiración/rotación de refresh tokens, recuperación de contraseña con token de un solo uso | Fase 2 |
| A.8.2 Gestión de accesos privilegiados | Sí | Acceso "sin filtro" de tenant solo para superadmin de plataforma, explícitamente marcado en código, uso auditado | Fase 2, reforzado Fase 13 |
| A.8.3 Restricción de acceso a la información | Sí | Managers tenant-aware por defecto; alcance "sobre lo propio" para profesional (`legal:read_all`, Fase 11 — un abogado sin ese permiso solo ve sus casos asignados; heredado por documentos/tareas del caso vía `core/owner_access.py`, Fase 11B; y por reportes/dashboard vía `employee_profile`, Fase 12) | Fase 2+, implementado a nivel de queryset desde Fase 11 |
| A.8.24 Uso de criptografía | Sí | TLS en tránsito (Nginx); hashing de contraseñas; secretos fuera del código; cifrado de backups en reposo | Fase 2 (hashing), Fase 14 (TLS/backups) |
| A.8.15 Registro (logging) | Sí | Logging estructurado RFC 5424 con correlation-id (`docs/logging.md`). `AuditLog` inmutable para acciones sensibles y para todo alta, cambio o baja de configuración y catálogos, con antes/después y sin secretos. Intentos de inicio de sesión fallidos auditados. Consulta filtrable en la pantalla Auditoría y exportación CSV, también auditada | Fase 2+; control ampliado 2026-12-17 |
| A.8.16 Monitoreo de actividades | Parcial | Logs estructurados preparados para ingestión por herramienta de monitoreo/alertas (hook a Sentry en Fase 14) | Fase 14 |
| A.8.25 Ciclo de vida de desarrollo seguro | Sí | Validación de entrada en serializers, uso exclusivo del ORM, revisión de dependencias (SCA), SAST en CI | Fase 2+, formalizado Fase 13 |
| A.8.8 Gestión de vulnerabilidades técnicas | Sí | Revisión SCA de dependencias con `pip-audit` (backend) y `npm audit` (frontend); ver "Revisiones de dependencias" abajo | Primera revisión 2026-08-17; automatización en CI en Fase 13 |
| A.8.26 Requisitos de seguridad de aplicaciones | Sí | Protección OWASP Top 10 (inyección, XSS, CSRF, SSRF, deserialización insegura) revisada explícitamente en Fase 13 | Fase 13 |
| A.8.28 Codificación segura | Sí | Estándares de `CLAUDE.md` (sin SQL crudo, sin `except: pass`, taxonomía de excepciones) | Transversal |
| A.8.13 Respaldo de información | Sí | Backups cifrados con restauración probada (`docs/backup-strategy.md`) | Fase 14 |
| A.5.24-A.5.30 Gestión de incidentes | Parcial | Logging estructurado + auditoría como base para detección; plan formal de respuesta a incidentes queda fuera del alcance de software (proceso organizacional) | Fase 14 (hooks técnicos) |
| A.5.34 Privacidad y protección de PII | Sí | Aislamiento estricto por tenant (ADR-001); control de acceso a datos clínicos con permiso granular separado del acceso al pipeline general (`lab_results:read/write`, Fase 9 — corrigió una exposición real encontrada en esa fase); auditoría de lectura sobre `LabResult` (Fase 9), de descargas de `Document` (Fase 11B) y de cada apertura del expediente odontológico (Fase 17.1); permisos `dental_records:*` y `dental_images:*` solo para el rol profesional | Fase 2+, controles granulares desde Fase 9 |
| A.5.36 Cumplimiento de políticas de seguridad | Parcial | Este documento y `docs/security-review.md` (Fase 13) sirven de evidencia técnica; la política formal es responsabilidad organizacional | Fase 13 |

**Convención de estado:** "Diseñado" = decisión tomada y documentada en Fase 1; "Fase N" = se implementa en esa fase; "Parcial" = el software provee la base técnica pero el control completo requiere proceso organizacional adicional.

## Revisiones de dependencias (A.8.8)

Evidencia de la gestión de vulnerabilidades técnicas. Herramientas: `pip-audit -r` (backend) y `npm audit` (frontend).

### 2026-08-17 — primera revisión SCA

19 vulnerabilidades encontradas, 19 cerradas. Ninguna había sido detectada antes porque no se había corrido SCA sobre el proyecto.

| Componente | De → a | Hallazgo |
|---|---|---|
| `django` | 5.0.14 → 5.2.17 (LTS) | **10 CVEs sin parche.** La rama 5.0 quedó EOL en abril de 2025, así que ningún fix llegaría nunca a ella; se migró a 5.2 LTS (soporte hasta 2028), manteniendo la decisión "Django 5" del ADR-000 |
| `djangorestframework-simplejwt` | 5.3.1 → 5.5.1 | PYSEC-2026-1305, en la ruta de autenticación |
| `pyjwt` | 2.10.1 → 2.13.0 | 7 advisories en verificación de tokens |
| `sqlparse` | 0.5.3 → 0.6.0 | GHSA-27jp-wm6q-gp25 |
| `pytest` | 8.2.2 → 9.1.1 | PYSEC-2026-1845 (solo entorno de desarrollo) |
| `react-router-dom` | 6.30.4 → 7.18.2 | 3 advisories de open redirect / XSS. **Único componente vulnerable que llega al navegador del usuario.** No existía fix en la rama 6.x: 6.30.4 era la última publicada y seguía afectada |
| `vite` | 5.4.x → 8.2.1 | HIGH: bypass de `server.fs.deny` en Windows, path traversal, esbuild (solo servidor de desarrollo) |
| `vitest` | 2.0.x → 4.1.10 | CRITICAL: lectura/ejecución arbitraria de archivos vía servidor UI (solo desarrollo) |

Arrastres por compatibilidad con Django 5.2: DRF 3.16.1, psycopg 3.2, celery 5.5, django-cors-headers 4.9, django-filter 25.2, drf-spectacular 0.28, gunicorn 23, django-stubs 5.2, pytest-django 4.14, pytest-cov 7.

**Verificación:** `pip-audit` y `npm audit` sin hallazgos; `manage.py check` sin issues; sin drift de migraciones; 328 tests backend recolectan sin error; 57/57 tests frontend en verde.

**Deuda abierta de esta revisión:** la suite `pytest` completa no se ejecutó contra PostgreSQL real (Docker no disponible en el equipo de desarrollo en esa fecha). El salto Django 5.0 → 5.2 está validado solo estáticamente y debe re-verificarse con `pytest` completo — con atención al test de concurrencia, que depende de `ExclusionConstraint` + `btree_gist`.

**Automatización pendiente (Fase 13):** correr ambos audits en CI y fallar el build ante vulnerabilidades de severidad alta o crítica, para que esta revisión deje de ser manual.

### 2026-12-21 — revisión al cerrar Odontología MVP-A (cerrada)

`pip-audit` no se volvió a correr en esta revisión. `npm audit` reporta **20 hallazgos: 2 críticos, 7 altos y 11 moderados**. Todos tienen actualización disponible, pero **todavía no se aplicó**.

| Componente | Severidad | ¿Llega al navegador del usuario? |
|---|---|---|
| `axios` | Alta | **Sí** |
| `follow-redirects` (vía axios) | Alta | **Sí** |
| `react-router` / `react-router-dom` | Alta / moderada | **Sí**. Ya se había actualizado el 2026-08-17 a 7.18.2; hay avisos nuevos |
| `vite` | Crítica | No, solo el servidor de desarrollo |
| `cross-spawn` | Crítica | No, herramientas de desarrollo |
| `ws`, `js-yaml`, `source-map-js`, `brace-expansion` | Alta | No, herramientas de desarrollo y build |
| `vitest`, `@vitest/coverage-v8`, `@typescript-eslint/*`, `minimatch` | Moderada | No |

**Cierre de las dependencias de producción (2026-12-21).** Las tres se actualizaron dentro de su versión mayor, sin cambios de código:

| Componente | De → a | Avisos cerrados |
|---|---|---|
| `axios` | 1.19.0 → 1.22.0 | 12 altos: prototype pollution, inyección de cabeceras, ReDoS, SSRF por redirecciones y bypass de proxy |
| `follow-redirects` (vía axios) | 1.16.0 → 1.16.3 | 3 altos: credenciales que seguían una redirección a otro origen |
| `react-router` / `react-router-dom` | 7.18.2 → 7.18.8 | 6 altos: open redirect, XSS, ReDoS, bypass de CSRF y prototype pollution |

**Verificación:**
- `npm audit --omit=dev` reporta **0 vulnerabilidades**.
- Vitest 508/508; `tsc -b`, `tsc -p e2e`, eslint y build sin errores.
- Suite E2E de Playwright: 171/171 contra el backend real.

**Cierre de las dependencias de desarrollo y build (2026-12-21, mismo día).** Al revisarlo de cerca, ninguna requería un salto de versión mayor:

| Componente | De → a | Avisos cerrados |
|---|---|---|
| `vite` | 8.2.1 → 8.4.5 | **Crítico:** ejecución remota de código si el servidor de desarrollo queda expuesto a la red. También archivos fuera de `server.fs.allow` y `launch-editor` en Windows. |
| `cross-spawn` (vía eslint) | 7.0.6 → 7.1.2 | **Crítico:** inyección de comandos en Windows al lanzar archivos por lotes. |
| `vitest` / `@vitest/coverage-v8` | 4.1.10 → 4.1.12 | Lectura de archivos fuera del proyecto vía `@vitest/mocker`. |
| `ws`, `js-yaml`, `source-map-js`, `brace-expansion`, `minimatch`, `@typescript-eslint/*` | parches con `npm audit fix` | 4 altos y moderados transitivos. |

**Verificación:**
- `npm audit` reporta **0 vulnerabilidades en total**, de producción y de desarrollo.
- Vitest 508/508 con cobertura.
- `tsc -b`, `tsc -p e2e`, eslint, build y prerender sin errores.
- E2E de Playwright: 171/171 sobre el nuevo servidor de desarrollo.

**Pendiente:** correr `npm audit` y `pip-audit` en el CI para que esta revisión deje de ser manual (Fase 13). `pip-audit` no se volvió a correr en esta revisión.

## Cambios que afectan a controles (2026-12-21, Odontología MVP-A)

| Control | Cambio | Evidencia |
|---|---|---|
| A.5.15 / A.8.3 Control de acceso | Historia clínica solo para el rol profesional; recepción y administración reciben `403`, y el menú no les muestra la sección. Sin el módulo activo, la respuesta es `404`. | `apps/modules/dental/tests/test_api.py`; E2E `e2e/dental/acceso.spec.ts` |
| A.8.3 Aislamiento por empresa | Expediente y perfil clínico heredan de `TenantAwareModel`; el número de HC es único por empresa. | pruebas de aislamiento del módulo |
| A.8.15 Registro / no repudio | Cada apertura del expediente y cada cambio del perfil quedan en `AuditLog`, **sin copiar datos clínicos**. | `test_api.py`; E2E `ficha.spec.ts` |
| A.5.34 Privacidad | El listado de pacientes solo expone datos administrativos. | E2E `expediente.spec.ts` |
| A.8.29 Pruebas de seguridad | La suite E2E comprueba el mínimo privilegio por rol en todo el programa: recepción sin reportes financieros ni auditoría, y el administrador de laboratorio sin validar resultados. | `frontend/e2e/` |
| A.8.31 Separación de entornos | Con `runserver`, desarrollo deja de usar conexiones persistentes, que agotaban PostgreSQL; producción no cambia. | `tests/test_settings_dev.py` |

## Cambios que afectan a controles (2026-10-24, rediseño de Dashboard y Agenda)

| Control | Cambio | Evidencia |
|---|---|---|
| A.5.15 / A.8.3 Control de acceso | `GET /api/users/me/` expone solo los permisos del propio usuario autenticado; la interfaz los usa para mostrar u ocultar acciones y degrada ocultando (nunca concediendo) si no cargan. La autorización real sigue en cada endpoint. | `apps/users/tests/test_me.py`, `docs/auth-rbac.md` |
| A.8.3 Aislamiento por empresa | `PATCH /api/appointments/{id}/notes/` y los nuevos filtros respetan el tenant; una cita de otra empresa responde 404 y no se modifica. | `apps/appointments/tests/test_agenda_api.py` |
| A.8.15 Registro / no repudio | La edición de notas de una cita queda en `AuditLog` (valor anterior y nuevo, usuario, correlation-id). | misma suite |
| A.8.28 Codificación segura | Estados y errores del servidor se muestran con mensajes sin jerga ni trazas; el cliente nunca interpreta texto del servidor como HTML. | `lib/errors.ts` y pruebas |
| Privacidad por diseño | El perfil del área privada no incluye datos de la empresa en metadatos públicos (`noindex`, sin JSON-LD en rutas autenticadas). | `docs/seo.md` |

Pendiente (Fase 13): revisión de permisos por rol de todos los endpoints nuevos con la batería de aislamiento por tenant.
