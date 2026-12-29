# Changelog

Todos los cambios notables de este proyecto se documentan en este archivo, orientados a negocio (qué cambia para quien usa o integra la plataforma, no el detalle técnico línea por línea — ese vive en `docs/checklist.md` y en el historial de commits).

El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). El proyecto avanza por fases numeradas (ver `docs/roadmap.md`), no por versiones semánticas todavía — mientras no haya un primer release público, los cambios se agrupan bajo `[Unreleased]`.

## [Unreleased]

### Added

- **Módulo Odontología (primera entrega del MVP):**
  - Los consultorios dentales pueden abrir el expediente de un paciente; cada uno recibe un número de historia clínica propio de la empresa (000001, 000002…).
  - El expediente registra alergias, medicación, antecedentes, contacto de emergencia y representante legal (para menores de edad).
  - Las alergias se muestran destacadas al abrir la ficha.
  - Se pueden adjuntar documentos e imágenes al expediente.
  - Solo el personal clínico ve la historia: recepción y administración agendan y cobran, pero no la leen.
  - Cada vez que alguien abre una historia queda registrado en la auditoría, sin copiar los datos de salud.
  - El expediente pertenece a la empresa, no a una sede, para que más adelante un paciente atendido en varias sedes conserve una sola historia.
- **Pruebas de extremo a extremo de todo el programa con Playwright** (`npm run test:e2e`): 171 escenarios recorren en un navegador real, contra el backend, cada módulo:
  - sesión, clientes, servicios, profesionales, horarios, citas, pagos, reportes y auditoría;
  - Taller, Laboratorio, Tienda, Legal y Odontología.

  También revisan que cada rol vea solo lo suyo, la accesibilidad de 44 pantallas en modo claro y oscuro, y el uso desde el celular.
- Usuario demo `bioquimica@laboratorioabc.demo` para probar la validación de resultados de laboratorio.
- **Cobertura del frontend medible** (`npm run test:coverage`).

### Fixed

- **Buscar clientes por nombre y apellido juntos** ahora funciona (antes «Ana Pérez» no encontraba a nadie; solo «Ana» o «Pérez» por separado). Afecta a todos los buscadores de clientes: Nueva cita, Pagos y Odontología.
- La sección Odontología del menú ya no aparece para recepción ni administración, que no tienen acceso a la historia clínica.
- **La búsqueda global encuentra por nombre completo:** antes «Carlos Andrade» no devolvía nada, aunque «Carlos» sí.
- **Control por voz:** los botones y enlaces se pueden activar diciendo lo que se ve en pantalla. Antes no se podía con «Ver detalle» en los listados de los módulos, los días de la agenda y los bloques de cita.
- En desarrollo local, la base de datos ya no rechaza conexiones con mucha actividad.

> **Aviso sobre la Fase 12B (API pública):** el trabajo de esta fase se hizo en un worktree aislado que **no está en `main`**: el commit `c52255d` eliminó el worktree y no existe ninguna rama con ese código (`backend/apps/integrations/` no existe). Por eso sus entradas ya no aparecen en "Added": esas capacidades **no forman parte del producto actual** y quedan por rehacer desde `docs/superpowers/plans/2026-08-16-fase-12b-public-api.md`. Lo que se había construido (y se perdió) era:
>
> - **Gestión de credenciales para integraciones de terceros**: las empresas ahora pueden crear y revocar sus propias API Keys y clientes OAuth2 desde `/api/integrations/`, para que sistemas externos (ERPs, herramientas de terceros) puedan conectarse a su cuenta sin compartir contraseñas de usuario. Cada credencial declara qué puede hacer (permisos granulares) y solo puede ver/modificar datos de la empresa que la creó — nunca de otra.
> - **Límite de peticiones por organización** para la futura API pública de integración: cada empresa tiene una cuota de peticiones por minuto (configurable por plan a futuro), con cabeceras estándar que informan cuánto le queda y cuándo se resetea.
> - **Reintentos seguros en la API pública (idempotencia):** cuando un sistema externo reintenta una operación de escritura tras un corte de red, la plataforma detecta el reintento y devuelve la misma respuesta en vez de repetir la acción — evita, por ejemplo, duplicar una cita o un pago por un reintento automático del lado del cliente.
> - **Consulta pública de clientes, servicios y disponibilidad**: los sistemas externos autorizados ya pueden, a través de la API pública, listar y dar de alta clientes, consultar el catálogo de servicios activos, y ver qué horarios están disponibles para un servicio en una fecha dada — sin exponer nunca a qué cliente pertenece un horario ocupado, solo si está libre.
> - **Reservar y cancelar citas desde la API pública**: un sistema externo autorizado ya puede agendar una cita para un cliente y cancelarla, con la misma protección contra choques de horario (dos reservas para el mismo turno) que usa el personal interno, y con la misma protección contra duplicados por reintento de red (idempotencia) descrita arriba — aplicada aquí al escenario de mayor riesgo del sistema. Registrar un pago desde esa misma vía queda para el siguiente incremento.

### Security

- **Dependencias del navegador sin vulnerabilidades conocidas:** se actualizaron `axios` (1.22.0), `follow-redirects` (1.16.3) y `react-router` (7.18.8). Cierran 21 avisos de severidad alta, entre ellos redirecciones abiertas, XSS, inyección de cabeceras y fuga de credenciales en redirecciones. 
- **Herramientas de desarrollo sin vulnerabilidades conocidas:** se actualizaron `vite` (8.4.5), `vitest` (4.1.12) y `cross-spawn` (7.1.2), entre otras. Cierran dos fallos críticos que afectaban a quien desarrolla, no al usuario final: ejecución remota de código si el servidor de desarrollo quedaba expuesto a la red, e inyección de comandos en Windows. `npm audit` queda en 0.
- Producción ahora también rechaza arrancar si `DJANGO_SECRET_KEY` conserva el valor de plantilla (`change-me`) o el valor inseguro de desarrollo, no solo si falta.
- Corregida una fuga de contexto entre peticiones: el middleware de empresa no restauraba la organización activa al terminar cada request, por lo que el contexto de una petición podía filtrarse a la siguiente que corriera en el mismo hilo.
- Corregido el único modelo de negocio que no respetaba el aislamiento automático entre empresas (organizaciones): el registro de auditoría (`AuditLog`) ahora filtra automáticamente por organización igual que el resto del sistema, en vez de depender de que cada pantalla lo filtrara a mano. Hoy no había ninguna fuga real porque la única pantalla que lo usa ya filtraba correctamente, pero cualquier código nuevo que se olvidara de hacerlo habría quedado expuesto.
- Si la plataforma se despliega a producción sin configurar la clave secreta o la contraseña de la base de datos, ahora el sistema se niega a arrancar en vez de arrancar en silencio con valores de desarrollo (adivinables).
- Agregado un toggle manual de tema claro/oscuro (antes solo se seguía la preferencia del sistema operativo, sin poder anularla desde la app).

### Added

- **Control de auditoría:**
  - Pantalla **Auditoría** (menú Configuración, permiso `audit:read`). Filtros por fechas, usuario, acción, tipo de registro y código de soporte; exportación CSV que también queda registrada.
  - Ahora se auditan las altas, cambios y bajas de clientes, servicios, profesionales, horarios, bloqueos, sucursales, usuarios, empresa, pacientes, motos, productos, audiencias y tareas. Cada cambio guarda el antes y el después, sin contraseñas ni tokens.
  - También se registran los cambios de permisos, los **intentos fallidos de inicio de sesión** y los restablecimientos de contraseña.
  - Migración `audit/0003`: campo `entity_label` y acciones `login_failed` y `export`.
- **Códigos de error específicos y catalogados** (`core/error_codes.py`): `slot_unavailable`, `invalid_status_transition`, `invalid_state`, `insufficient_stock`, `duplicate_record`, `record_in_use`, `token_invalid`, `endpoint_not_found`, `malformed_request` y otros, cada uno con estado HTTP y descripción (docs/error-handling.md). El frontend puede decidir por código en vez de por texto.
- **Frontend:** los errores inesperados muestran un código de soporte corto (derivado del `request_id`) para encontrar el log exacto. Hay mensajes claros para «sin conexión» y «servicio no disponible». Las pantallas que no cargan explican la causa real (por ejemplo, falta de permiso). Si una pantalla falla al pintarse, el `ErrorBoundary` muestra un aviso con «Reintentar» en lugar de dejarla en blanco.
- **La interfaz escala según la pantalla:** en iMac y sobre todo en TV de sala (por ejemplo 75" en 4K) todo crece en proporción, en lugar de verse diminuto en una franja central con grandes espacios vacíos. MacBook e iPad conservan su tamaño. En iPad, botones y campos tienen tamaño táctil y la altura respeta la barra de Safari. La Agenda escala sin desalinear las citas.
- **Todas las pantallas internas usan ya el nuevo diseño** (claro y oscuro, tablas legibles, estados de carga/vacío/error, acciones según permisos): además de las de abajo, pagos, notificaciones, reportes, búsqueda, documentos y tareas, y los módulos **Taller, Laboratorio, Tienda y Legal**. Se eliminó el CSS antiguo que había quedado sin uso.
- **Búsqueda en vez de listas recortadas:** al registrar un pago, una moto, una orden de trabajo, un pedido de laboratorio, un pedido de tienda o un caso legal, el cliente, la moto, el paciente o el producto se buscan escribiendo (antes las listas solo ofrecían los primeros 20). Las listas de motos, órdenes, pacientes, productos, pedidos y casos también tienen buscador.
- **Nombres en lugar de códigos internos:** las órdenes de trabajo muestran placa y dueño; los pedidos de laboratorio, paciente y profesional que solicita; los pedidos de tienda, cliente, sucursal y el producto de cada línea; los casos legales, cliente y abogado responsable, y en la cronología quién registró cada evento.
- **Pagos:** registrar un pago eligiendo al cliente y, si se quiere, una de sus citas; los reembolsos se confirman antes de enviarse.
- **Notificaciones:** filtro «Todas / Sin leer» y contador de no leídas que se actualiza en la barra superior al marcarlas.
- **Reportes** en el menú, con indicadores, gráfico por estado, productividad por profesional y resumen del módulo activo.
- **Búsqueda global** agrupada por tipo, con enlaces directos (una cita abre la Agenda en su día).
- **Taller:** historial de la moto con sus órdenes, «Nueva orden» precargada desde la moto, color/VIN/motor/fecha de compra, y confirmación antes de marcar una moto como entregada.
- **Laboratorio:** validar un resultado exige el permiso de validación clínica y se confirma (queda auditado).
- **Tienda:** variantes con atributos (talla, color…), total del pedido y aviso de stock bajo; cancelar un pedido se confirma.
- **Legal:** audiencias que se marcan como realizadas, postergadas o canceladas, tareas vencidas resaltadas, y cerrar o archivar un caso se confirma.
- **Clientes, Servicios y Profesionales con el nuevo diseño:** tablas legibles en claro y oscuro, búsqueda de clientes que espera a que termines de escribir, filtros, paginación con total, estados vacíos y de error, y acciones según tus permisos (quien solo puede consultar ya no ve botones de editar o eliminar).
- **Historial del cliente con sus citas** (las 50 más recientes, con servicio, profesional y estado) y botón **«Nueva cita»** que abre la reserva con el cliente ya elegido.
- **Profesionales:** ahora se puede elegir su sucursal desde la app, y un acceso directo «Horario» abre su horario en la pantalla de Horarios.
- **Servicios:** ahora se puede elegir en qué sucursales se ofrece cada servicio (sin marcar ninguna, en todas).
- **Pantalla de Horarios** (`/horarios`, menú Configuración): la administración y la recepción ya pueden definir sin entrar al admin el horario semanal de cada sucursal y de cada profesional, con sus descansos, y registrar bloqueos por fecha (vacaciones, feriados, ausencias, bloqueos manuales) para toda la empresa, una sucursal o un profesional. Avisa qué profesionales no recibirán citas por no tener horario propio. Los profesionales la ven en modo consulta.
- **Validación de horarios:** el sistema rechaza dos tramos del mismo tipo que se crucen el mismo día para la misma sucursal o profesional (antes se aceptaban y la agenda podía ofrecer huecos duplicados), con un mensaje claro de qué pasó.
- **Dashboard rediseñado:** elige el período (hoy, 7 o 30 días, este mes) y compáralo con el anterior; indicadores con variación solo cuando existe una base real de comparación, gráficos de citas e ingresos con detalle al pasar el ratón o con el teclado, servicios más solicitados con porcentaje, próximas citas y accesos rápidos según tus permisos.
- **Agenda completa:** vistas por día (una columna por profesional), semana, mes, por profesional y lista; filtros por profesional, servicio y estado que se guardan en la dirección de la página; cita con alto proporcional a su duración, hora actual, huecos libres y horario laboral sombreado; clic en un hueco para crear la cita; panel con el detalle de cada cita y las acciones que su estado permite (confirmar, iniciar, completar, no asistió, reprogramar, cancelar) y edición de notas.
- **Nueva cita por grupos** (cliente, servicio, profesional, fecha y horario, información adicional) con resumen en vivo, horarios ocupados identificados, búsqueda de cliente sin cargar todo el listado y aviso claro si otra persona toma el horario mientras tanto.
- **Barra lateral colapsable**, barra superior con título de la pantalla, notificaciones sin leer y perfil.
- **Nueva imagen visual de la aplicación** (Tailwind CSS v4, tipografía Inter, iconos lucide): barra lateral de 256 px con navegación agrupada por sección y por módulo activo, barra superior de 64 px, menú desplegable en móvil, login en dos paneles y **Dashboard rediseñado** (rejilla de 12 columnas, indicadores con icono, gráficos en tarjetas de igual altura, estado de carga con esqueleto). Modo claro/oscuro intacto, con contrastes AA verificados. Las demás pantallas conservan su funcionamiento y se irán migrando por partes (`docs/design-system.md`).
- **Sitio público indexable**: página de inicio, `/funcionalidades` y `/para-negocios`, con un H1 propio por página, preguntas frecuentes y contenido que solo describe lo que el producto hace hoy. Cada página se genera como HTML estático en el build, con título, descripción, canonical, Open Graph y datos estructurados propios, más `robots.txt`, `sitemap.xml` y `llms.txt`. El área privada queda marcada `noindex`. No se garantiza ni se ha verificado ninguna indexación (`docs/seo.md`).
- Pruebas de regresión de SEO: metadatos únicos por página, robots/sitemap coherentes, jerarquía de encabezados sin saltos, JSON-LD válido y hidratación sin desajustes (88 pruebas de frontend al cerrar esa etapa; 263 en la validación del 2026-10-24).
- **Integración continua (CI) y pipeline Jenkins:** cada cambio pasa automáticamente por lint, pruebas y build, tanto en GitHub Actions (backend contra PostgreSQL y Redis reales) como en un `Jenkinsfile` con ejecución selectiva (solo corre backend o frontend según lo que cambió), caché, notificaciones (GitHub, Telegram, correo) y estrategia de ramas `feature/*` → `staging` → `main`. Guía en `docs/jenkins/CONFIGURACION.md`.
- **Validación completa en Docker** (2026-10-24): 346 pruebas de backend y 263 de frontend en verde, cobertura de backend 91%, con PostgreSQL y Redis reales.
- **Primera ejecución de la suite completa contra PostgreSQL real** (2026-08-25): hasta entonces las pruebas del backend solo se habían verificado de forma estática. Los defectos que salieron están en "Fixed".
- **Evaluación de despliegue en Vercel** (`docs/adr-002-viabilidad-despliegue-vercel.md`): propuesta, no implementada. Concluye que se puede, pero exige reescribir Celery Beat como cron jobs y abandonar la portabilidad "cualquier proveedor con Docker" de ADR-000.
- **Contrato formal de la API pública de citas (OpenAPI 3) y colección Postman lista para probar** (2026-10-29, taller ISWZ3104 · Semana 3, en `docs/talleres/Semana3_API_REST/`): un sistema externo (portal de reservas, app móvil, CRM de una aseguradora) ya puede ver exactamente cómo integrarse con la plataforma **antes** de que la API esté terminada: qué recursos existen (servicios, disponibilidad, clientes, citas y cancelaciones), qué enviar, qué recibirá y qué hacer ante cada error. Incluye:
  - 10 operaciones con ejemplos reales de cada respuesta, y un catálogo de 12 códigos de error que le dice al integrador qué hacer en cada caso (por ejemplo, "el horario se acaba de ocupar: vuelve a consultar disponibilidad" frente a "ese horario está fuera de la jornada: elige otro").
  - Protección contra dos problemas típicos de integración: reservas duplicadas por reintentos de red (`Idempotency-Key`) y cambios que se pisan cuando dos sistemas modifican la misma cita a la vez (`ETag`/`If-Match`).
  - Una colección Postman con 22 pruebas (flujo completo de reserva y 11 escenarios de error) que verifican que cada respuesta cumpla el contrato. Funciona sin backend contra un servidor simulado generado desde el propio contrato, y luego sirve tal cual para comprobar la implementación real.
  - README con las 11 decisiones de diseño justificadas.

  Diferencia a reconciliar: el contrato modela la cancelación como `POST /appointments/{id}/cancellation` (un recurso, no un verbo), mientras que `docs/public-api.md` documenta `POST /appointments/{id}/cancel/`. Falta decidir cuál queda como definitiva antes de publicar la v1.
- **Plan documentado (sin implementar todavía) para el portal de autoservicio de clientes:** se identificó que, aunque el rol "Cliente" existe desde el inicio del proyecto, hoy ningún cliente final puede reservar, cancelar o reprogramar una cita por sí mismo — solo el personal de la empresa puede hacerlo por él. Se documentó el diseño (login sin contraseña por código enviado al email, en vez de un sistema de contraseñas nuevo) y el plan de implementación en `docs/superpowers/plans/2026-08-19-fase15-portal-clientes.md`, pendiente de una decisión de producto antes de empezar a construirlo.

### Fixed

- **Un registro duplicado (p. ej. un SKU repetido) devolvía 500 «error inesperado»**; ahora es 409 `duplicate_record` con un mensaje claro, sin filtrar nombres de constraints.
- **Rutas `/api/` inexistentes devolvían una página HTML**; ahora es JSON uniforme (`endpoint_not_found`).
- **Errores con jerga interna:** un token inválido exponía la estructura de simplejwt en `details`, y la validación decía «La solicitud no pudo procesarse.». Ahora el mensaje es claro («Tu sesión expiró…», «password: Este campo es requerido.»).
- **Cambios de estado no permitidos mostraban códigos internos** («No se puede pasar de 'completed' a 'confirmed'»); ahora usan los nombres en español.
- **429 perdía la cabecera `Retry-After`**; ahora se conserva y `details.retry_after` indica cuántos segundos esperar.
- **Al iniciar sesión con otra cuenta sin haber cerrado la anterior, la app seguía mostrando el nombre, el menú de módulos y los permisos de la cuenta previa** (los datos sí eran los de la cuenta nueva, porque el servidor filtra por empresa). Ahora cada inicio de sesión recarga empresa, perfil y permisos.
- **Tienda: el detalle de un pedido mostraba el identificador interno de cada producto** en lugar de su nombre.
- **Laboratorio: si registrar una muestra o un resultado fallaba, se borraba lo escrito**; ahora se conserva y se muestra el motivo. El estado de la muestra aparece traducido.
- **Legal:** la cronología mostraba los códigos internos de los eventos del sistema (`status_change`, `'in_review'`); ahora se leen «Cambio de estado: de En revisión a Activo». La fecha de una audiencia se envía con la zona horaria del navegador.
- **Notificaciones:** el total de no leídas contaba solo la página visible.
- **Reportes:** el rango por defecto usaba la fecha UTC (por la noche, en Ecuador, saltaba al día siguiente).
- **Documentos y tareas:** quien solo puede consultar veía el formulario de carga, que luego el servidor rechazaba.
- **Eliminar un profesional, servicio o cliente con citas daba un error inesperado (500).** Ahora el sistema responde que no se puede eliminar porque tiene registros asociados y sugiere desactivarlo; el registro y su historial se conservan.
- **El historial del cliente nunca mostraba sus citas** (la API devolvía siempre una lista vacía, pendiente desde la Fase 3).
- **Formulario de profesional:** solo ofrecía los primeros 20 servicios para asignar; ahora ofrece todos.
- **Nueva cita:** en ventanas de poca altura el botón «Guardar cita» del resumen lateral podía quedar fuera de la pantalla.
- **Agenda:** mostraba solo las primeras 20 citas del período (una semana o un mes con más citas quedaba incompleto) y resolvía el nombre de clientes y servicios con una sola página de resultados, por lo que podían aparecer identificadores en lugar de nombres.
- **Agenda:** ofrecía «Reprogramar» en citas pendientes, acción que el sistema rechaza; ahora solo se ofrece cuando es válida.
- **Dashboard:** «citas de hoy» usaba la fecha del servidor, de modo que por la noche (hora de Ecuador) mostraba el día siguiente; ahora usa la zona horaria de la empresa.
- Al abrir una cita desde un enlace dentro de la Agenda cambiando de fecha, el panel podía cerrarse solo; corregido con prueba de regresión.
- **Citas: el listado quedaba siempre vacío.** Una limpieza de código reciente eliminó por error la construcción por-petición de la consulta de citas, de modo que el listado y las acciones sobre citas existentes (confirmar, cancelar, reprogramar) no encontraban ninguna cita. Detectado al correr la suite completa en Docker (6 pruebas fallaban) y corregido antes de llegar a producción.
- Formato de código unificado (`ruff format`) en 18 archivos, que hacía fallar la verificación de estilo del CI.
- Encontrados al correr la suite contra PostgreSQL real (commit `776a113`):
  - **Disponibilidad:** el motor no fijaba su propia empresa al usarse fuera de una petición web (por ejemplo desde tareas en segundo plano), con riesgo de resultados vacíos.
  - **Montos incorrectos:** en Taller y Tienda, si el precio llegaba como texto el subtotal se repetía como cadena en vez de multiplicarse; además el total de una orden de trabajo podía calcularse sobre una lista desactualizada de ítems.
  - **Límite de intentos de login:** no leía la configuración en tiempo de ejecución, así que cambiarla no tenía efecto.
  - **Documentos:** la subida de archivos fallaba por una longitud máxima insuficiente del nombre guardado.
  - **Legal:** la fecha de apertura de un caso se guardaba como fecha-hora en un campo de solo fecha, rompiendo la respuesta de la API.
  - **Notificaciones y datos demo:** referencias a un acceso sin filtro por empresa que no existía, en 253 lugares y con código de producción incluido.
- Corregido, antes de que llegara a producción, un defecto de diseño en el plan de la API pública que habría dejado sin efecto la protección contra reintentos duplicados (idempotencia) justo en el recurso de citas — el escenario de mayor riesgo (una cita duplicada por un reintento de red). Se detectó durante la implementación de esa protección, no en revisión posterior.
- Corregidas violaciones de estilo de código (líneas demasiado largas) que habían quedado sin detectar en trabajo previo de integraciones, y se endureció una prueba automatizada que verificaba un fallo de autenticación de forma demasiado genérica.

### Changed

- **Paleta neutra:** el morado/índigo de botones, menú y enlaces se cambió por un grafito neutro, y el modo oscuro deja el azul marino por grises. Los estados «En proceso» y los avisos informativos pasan a verde azulado. Todos los contrastes siguen cumpliendo WCAG AA.
- La API de horarios (`/api/schedules/`) admite filtros `branch`, `employee`, `weekday` e `is_break`; la de bloqueos (`/api/availability-blocks/`), `branch`, `employee`, `reason` y rangos de fecha (`date__gte`, `date__lte`).
- Paleta y estilo visual unificados (claro y oscuro) con colores de estado de cita consistentes en toda la aplicación; revisada con una auditoría automática de accesibilidad sin hallazgos. Dos grises/fondos se ajustaron respecto a la propuesta para alcanzar el contraste mínimo.
- La respuesta de la API de citas incluye ahora los nombres del cliente, servicio, profesional y sucursal; la lista de notificaciones admite `?unread=true`; nuevo `GET /api/users/me/` y `PATCH /api/appointments/{id}/notes/`.
- Actualizada la migración de dependencias de seguridad (Django y librerías relacionadas) — trabajo en curso, documentado en detalle en `docs/security-iso27001.md` y `docs/roadmap.md`.
- Verificado de punta a punta (compilación, análisis de estilo y pruebas automatizadas) que la actualización de dependencias del frontend hecha anteriormente no rompió ninguna pantalla existente — quedaba pendiente de confirmar.
