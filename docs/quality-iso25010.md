# Plan de calidad — ISO/IEC 25010

Objetivos medibles por característica. Se revisan al cierre de cada fase (criterio de "fase terminada" en `CLAUDE.md`).

| Característica | Objetivo medible | Cómo se verifica |
|---|---|---|
| 1. Adecuación funcional | 100% de los criterios de aceptación del spec de la fase cubiertos por al menos un test de aceptación/E2E | Suite de tests de aceptación por fase (`docs/test-plan.md`) |
| 2. Eficiencia de desempeño | p95 de endpoints CRUD < 300 ms bajo carga de datos demo; 0 consultas N+1 detectadas en endpoints de listado; paginación obligatoria en todo endpoint de lista | `django-silk`/`nplusone` en dev, revisión de `EXPLAIN ANALYZE` en consultas críticas (disponibilidad, reportes), tests de performance puntuales en motores críticos |
| 3. Compatibilidad | API pública versionada sin breaking changes dentro de `v1`; contrato OpenAPI válido y estable | Generación de OpenAPI en CI + diff de contrato entre versiones |
| 4. Usabilidad | Mensajes de error entendibles (formato uniforme, sin jerga técnica ni stack traces); UI responsive (mobile/desktop) en flujos clave (agenda, reserva) | Revisión manual de UX por fase; checklist de accesibilidad básica (contraste, labels de formularios) |
| 5. Fiabilidad | 0 excepciones no manejadas devueltas como 500 sin logging; backups restaurables probados al menos trimestralmente | Exception handler global (`docs/error-handling.md`); simulacro de restauración (`docs/backup-strategy.md`) |
| 6. Seguridad | 0 hallazgos críticos/altos abiertos en la revisión de seguridad (Fase 13); 100% de acciones sensibles auditadas | `docs/security-review.md` (Fase 13), checklist OWASP Top 10 |
| 7. Mantenibilidad | Cobertura ≥ 80% global, ≥ 90% en componentes críticos; complejidad ciclomática por función ≤ 10; 0 lógica de negocio en vistas/serializers (verificado por revisión) | `pytest-cov`, `ruff`/complexity linter, revisión de arquitectura por capas |
| 8. Portabilidad | El stack completo levanta con `docker-compose up` en un entorno limpio sin pasos manuales adicionales; toda config sensible vía variables de entorno | Verificación manual en Fase 2 y Fase 14; `docker-compose config` en CI |

Estos objetivos se revisan y ajustan si la experiencia de una fase muestra que un umbral es poco realista; cualquier ajuste se documenta aquí con la razón.

## Resultados medidos — Dashboard y Agenda (2026-10-24)

| Característica | Objetivo | Resultado | Cómo se midió |
|---|---|---|---|
| Usabilidad / accesibilidad | 0 violaciones WCAG 2.1 AA en pantallas nuevas | **0** en 8 pantallas × claro y oscuro (login, Dashboard, Agenda semana/día/mes/lista, detalle de cita, Nueva cita) | axe-core con Edge headless; incluye contraste real. Manual, fuera del CI |
| Usabilidad / teclado | Flujos críticos sin ratón | Recorrer gráficos con flechas, abrir/cerrar el panel de la cita con Enter/Escape con retorno de foco, crear la cita desde el formulario | Recorrido E2E 17/17 + pruebas de componentes |
| Eficiencia de desempeño | Sin N+1 en listados | Lista de citas con nombres en ≤ 12 consultas con 5 o más citas (no crece con el número de citas) | `django_assert_max_num_queries` |
| Fiabilidad | Un fallo no se confunde con «sin datos» | Error de red, 403, filtros sin resultados y período vacío se muestran por separado; datos de otra consulta nunca se usan como actuales | Pruebas de `CalendarPage` y `DashboardPage` |
| Adecuación funcional | Cifras comparables y veraces | Variación solo con base de comparación; «hoy» según la zona horaria de la empresa | Pruebas de `period`, `format` y `business_today` |
| Mantenibilidad | Lógica fuera de la UI | Rangos, rejilla horaria, URL, acciones por estado y agrupación en módulos puros con pruebas unitarias | `features/appointments/agenda/*.test.ts` |
| Eficiencia (front) | Core Web Vitals (LCP ≤ 2,5 s, INP ≤ 200 ms, CLS ≤ 0,1) | **Sin medir** | Pendiente: Lighthouse y datos de campo sobre el despliegue real |

## Resultados medidos — Odontología MVP-A y E2E de todo el programa (2026-12-21)

| Característica | Objetivo | Resultado | Cómo se midió |
|---|---|---|---|
| Adecuación funcional | Cada criterio de aceptación con al menos un test de aceptación/E2E | 171 escenarios E2E: core, Taller, Laboratorio, Tienda, Legal y Odontología, incluidas las transiciones de estado completas y la separación de funciones por rol | Playwright contra el backend real (`frontend/e2e/`); dos corridas seguidas sin fallos |
| Usabilidad / accesibilidad | 0 violaciones WCAG 2.1 AA | **0** en 44 pantallas × claro y oscuro (todas las del programa) | axe-core dentro de Playwright, automatizado; antes era manual y cubría 8 pantallas |
| Usabilidad / accesibilidad | Nombre accesible que contiene el texto visible (WCAG 2.5.3) | Corregido en 7 componentes: «Ver detalle» de cuatro listados, cabeceras de día, celdas del mes y bloques de cita | Encontrado por la suite axe; con test de regresión (`AppointmentBlock.test.tsx`) |
| Usabilidad / responsive | Sin desplazamiento horizontal en el celular | 17 pantallas en Pixel 7; menú y ficha odontológica usables con toques | `e2e/transversal/responsive.spec.ts` |
| Adecuación funcional | Búsqueda que entiende nombre y apellido juntos | Clientes y búsqueda global encuentran «Carlos Andrade»; antes, 0 resultados | `tests/test_search.py`, pruebas de API |
| Fiabilidad | Sin errores 500 bajo carga en desarrollo | Corregido el agotamiento de conexiones a PostgreSQL con `runserver` | `tests/test_settings_dev.py` |
| Mantenibilidad | Cobertura ≥ 80 % global, ≥ 90 % en lo crítico | Backend 91 % (código de Odontología y perfil clínico 94–100 %); frontend 87 % de líneas. **Pendientes:** `core/owner_access.py` 59 % y `core/permissions.py` 80 % | `pytest --cov`, `npm run test:coverage` |
| Seguridad | 0 hallazgos críticos o altos abiertos | **Se cumple en el frontend:** `npm audit` con 0 vulnerabilidades, de producción y de desarrollo, tras actualizar `axios`, `follow-redirects`, `react-router`, `vite`, `vitest` y `cross-spawn`. El backend (`pip-audit`) no se revisó de nuevo en esta fecha | `npm audit`, 2026-12-21 |

