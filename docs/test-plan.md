# Plan Maestro de Pruebas (ISTQB)

## Niveles de prueba

| Nivel | Alcance | Herramienta | Cuándo |
|---|---|---|---|
| Unitaria (componente) | Funciones/clases aisladas: servicios de dominio, motor de disponibilidad, motor de reservas, validadores | pytest, sin base de datos donde sea posible (mocks de repositorio) o con `pytest-django` en modo transaccional | Cada fase, TDD |
| Integración | Interacción entre componentes: caso de uso + ORM + base de datos real de test, managers tenant-aware, middleware | pytest-django con PostgreSQL de test | Cada fase |
| Sistema (API E2E) | Flujo HTTP completo: request → auth → permisos → vista → servicio → base de datos → respuesta | `APIClient` de DRF, `pytest-django` | Cada fase, sobre los endpoints nuevos |
| Aceptación | Criterios de negocio del spec (p. ej. "un usuario de la Empresa A nunca ve datos de la Empresa B") | Tests E2E etiquetados como aceptación, mapeados 1:1 a un criterio del spec de la fase | Cada fase, antes de cerrarla |

Pirámide de pruebas: mayoría unitarias, capa media de integración, pocos E2E — los E2E cubren flujos críticos completos (reserva de cita, activación de módulo, doble reserva concurrente), no cada combinación posible.

## Técnicas de caja negra (basadas en especificación)

- **Particiones de equivalencia:** p. ej. para duración de servicio (positiva válida / cero / negativa / no numérica), para email de cliente (válido / formato inválido / vacío), para rol de usuario (cada uno de los 5 roles como partición separada de permisos).
- **Análisis de valores límite:** duraciones de cita en el borde exacto del horario laboral (empieza justo al abrir, termina justo al cerrar, un minuto antes/después); solapamiento de horarios en el límite exacto (cita termina exactamente cuando otra empieza — no es conflicto; termina un minuto después — sí es conflicto).
- **Tablas de decisión:** reglas de disponibilidad (combinaciones de horario base × descanso × bloqueo × cita existente → slot disponible o no) y reglas de permisos (rol × recurso × acción → permitido/denegado), incluida la matriz de `docs/auth-rbac.md`.
- **Transición de estados:** cobertura de las máquinas de estado de `Appointment` (`docs/booking-engine.md`), `WorkOrder`, `LabOrder`/`LabTest`/`Sample`, `Order`, `LegalCase` — tanto transiciones válidas como intentos de transición inválida (deben rechazarse con `ConflictError`).

## Técnicas de caja blanca (basadas en estructura)

- Cobertura de sentencias y de ramas medida con `pytest-cov`.
- Foco explícito en cubrir todos los caminos de decisión de los motores de disponibilidad y reservas (cada validación de la lista 1-8 del motor de reservas debe tener al menos un test que la haga fallar y uno que la pase).
- Revisión de complejidad ciclomática (objetivo ≤ 10 por función, `docs/quality-iso25010.md`) como proxy de cuántos caminos hay que cubrir.

## TDD (Red-Green-Refactor)

Para toda lógica de negocio nueva: (1) escribir el test que falla, (2) escribir el código mínimo que lo hace pasar, (3) refactorizar manteniendo los tests en verde. Cada fase muestra los tests junto con o antes que la implementación correspondiente.

## Cobertura mínima

- ≥ 80% global del backend.
- ≥ 90% en: motor de disponibilidad, motor de reservas, módulo de pagos, capa de control de acceso (permission classes, managers tenant-aware).

## Criterios de entrada/salida por fase

- **Entrada:** la fase anterior está cerrada (tests en verde, `docs/` actualizado); los modelos/servicios de los que depende la fase actual existen.
- **Salida:** todos los tests de la fase (unitarios, integración, sistema, aceptación) pasan; cobertura dentro del umbral; no hay migraciones pendientes; `docs/` actualizado; commit propuesto.

## Gestión de defectos

Todo defecto encontrado (en desarrollo, revisión o en la auditoría de Fase 13) se reproduce primero con un test que falla (test de regresión), luego se corrige el código hasta que ese test pasa. El test de regresión permanece en la suite indefinidamente.

## Datos de prueba

- Datos ficticios generados por fixtures de pytest (`conftest.py` por app, creación directa vía `Model.objects.all_objects.create(...)`), nunca datos reales de clientes. `factory_boy` no se adoptó en la práctica — las fixtures directas resultaron suficientes y más explícitas para este tamaño de suite; se reconsideraría solo si la duplicación entre `conftest.py` crece demasiado.
- Cada fase mantiene y amplía un comando de seed/demo (`manage.py seed_demo`) con organizaciones de rubros distintos para poder probar aislamiento multitenant de forma manual y automatizada (ver criterio de éxito general en `CLAUDE.md`): "Motors Ecuador" (Taller), "Laboratorio ABC" (Laboratorio), "UrbanStore" (Tienda, Fase 10) y "Estudio Jurídico XYZ" (Legal, Fase 11).
- Datos sensibles de los módulos laboratorio/legal en el seed son siempre ficticios y claramente identificables como tales (nombres de prueba, no combinaciones que parezcan datos reales).

## Pruebas de interfaz, accesibilidad y extremo a extremo (añadido 2026-10-24)

- **Unitarias de lógica de presentación (vitest):** rangos y navegación de fechas, rejilla horaria (solapes, carriles, ventana visible, franjas fuera de horario), esquema de URL de la Agenda, acciones permitidas por estado (espejo de `VALID_TRANSITIONS`), variación porcentual, escala de gráficos, paginación completa, reloj del negocio por zona horaria. Técnicas: valores límite (cambio de mes, febrero bisiesto, medianoche) y particiones de equivalencia.
- **Componentes e integración (vitest + Testing Library):** Dashboard (permisos financieros, períodos, variación, estados vacíos y de error), Agenda (vistas, carga de todas las páginas, filtros, panel, acciones, 403 y error de red distintos de «sin citas») y Nueva cita (validación, payload, precarga, conflicto 409, envío duplicado). Cada defecto encontrado se reprodujo con un test antes de corregirse (p. ej. la carrera al abrir una cita tras cambiar de fecha, el borrado del profesional precargado al elegir servicio).
- **Backend (pytest, contra PostgreSQL real):** nombres en la lista de citas sin N+1, filtros, edición de notas con auditoría y aislamiento multiempresa, `GET /users/me/`, filtro de no leídas, «hoy» según la zona horaria de la empresa.
- **Accesibilidad:** axe-core (WCAG 2.0/2.1 A y AA) con Edge headless sobre las pantallas principales en claro y oscuro. Manual, no automatizado en el CI.
- **Extremo a extremo:** guion con Puppeteer + Edge contra el backend real (crear cita desde el formulario, editar notas, reprogramar, cancelar, teclado y filtros). Manual, no automatizado en el CI; se recomienda adoptar Playwright en la Fase 13/14.

## Migración de pantallas y módulos al sistema de diseño (añadido 2026-12-17)

- **Reglas puras por módulo (vitest):** `motoRules`, `labRules`, `storeRules`, `legalRules`, `reportRules`, `searchRules`, `taskRules`. Técnicas: transición de estados (siguiente paso de laboratorio y el permiso que exige, transiciones que requieren confirmación), tablas de decisión (validación de formularios), particiones de equivalencia y valores límite (stock en el mínimo, tareas que vencen hoy o ayer, filas de prueba vacías o repetidas).
- **Componentes:** cada pantalla migrada prueba lectura frente a escritura (quien solo consulta no ve formularios ni acciones), validación antes de llamar a la API, payload recortado, navegación tras crear y confirmación en acciones irreversibles.
- **Regresiones con test previo a la corrección:** pedido de tienda que mostraba el UUID de la variante, formulario de laboratorio que se vaciaba aunque la acción fallara, eventos legales con códigos internos y fecha de audiencia sin zona horaria.
- **Backend:** nombres legibles con `django_assert_max_num_queries` (sin N+1) y `?search=` parametrizado en motos, órdenes, pacientes, productos, variantes, pedidos y casos.
- **Pendiente:** axe sobre estas pantallas y medir la cobertura del frontend (`@vitest/coverage-v8` no está instalado).
- **Escalado por pantalla (2026-12-17):** pruebas unitarias de `pxToRem` y `layoutScale`; verificación en navegador en iPad (vertical y horizontal), MacBook Air, iMac 2560 y TV 4K 3840×2160 (alineación cita/hora en la Agenda, sin desplazamiento horizontal). La emulación de puntero táctil no se probó en un iPad real.
- **Manejo de errores (2026-12-17):** `tests/test_error_handling.py` cubre el catálogo completo, el SKU duplicado (409, antes 500), la ruta inexistente en JSON, el token inválido sin jerga, el JSON roto, la validación con mensaje por campo, la transición con nombres legibles y el 429 con `Retry-After`. En frontend, `errors.test.ts` (red, 5xx sin formato, código de soporte), `ResourceView.test.tsx` (403 explicado) y `ErrorBoundary.test.tsx`. Verificado también con curl contra el backend en ejecución.
- **Control de auditoría (2026-12-17):** `apps/audit/tests/test_audit_control.py` cubre:
  - auditoría de alta, cambio y baja con antes/después;
  - que guardar sin cambios no genere registro y que una baja rechazada no cuente como eliminación;
  - que no se guarden secretos;
  - el inicio de sesión fallido, con cuenta real y como evento de plataforma;
  - los filtros (acción, tipo, usuario, fechas, código de soporte), el permiso requerido y las opciones de filtro por empresa;
  - el CSV filtrado, con su propia auditoría.

  En el frontend: `auditLabels.test.ts`, `AuditPage.test.tsx` (tabla, filtros, enlace por URL, exportación, estado vacío) y `navigation.test.ts` (menú según permisos). Se verificó en el navegador con la cuenta demo de Motors.
