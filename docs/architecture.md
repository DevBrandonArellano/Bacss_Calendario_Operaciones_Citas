# Arquitectura de la plataforma

> Estado al 2026-12-21. Describe lo que **existe en el código** hoy. Lo planificado se marca como tal.
> Las decisiones de fondo viven en los ADR: [`adr-000`](adr-000-stack-tecnologico.md) (stack), [`adr-001`](adr-001-estrategia-multitenant.md) (multitenancy) y [`adr-002`](adr-002-viabilidad-despliegue-vercel.md) (Vercel, no adoptado).

## 1. Visión general

Plataforma **SaaS multiempresa (multitenant) y modular** para gestionar citas y operaciones. Hay un solo código base. Cada empresa ve el **core** común y, además, los **módulos de rubro** que tenga activados: Taller de motos, Laboratorio clínico, Tienda, Despacho legal y Odontología.

Modelo conceptual: **Empresa → Sucursal → Usuarios → Clientes → Servicios → Agenda → Citas → Operaciones del módulo**.

Estilo arquitectónico:
- **Monolito modular.** Un solo despliegue de backend, con módulos aislados por convención y por pruebas de arquitectura.
- **API-first.** El frontend React consume la API REST, igual que lo harán una app móvil o terceros.
- **Clean Architecture pragmática.** Vistas (E/S) → casos de uso (reglas de negocio) → ORM (persistencia).

## 2. Contexto y diagramas

Los diagramas C4 de los cuatro niveles (contexto, contenedores, componentes y código) están en [`architecture-c4.md`](architecture-c4.md). Los procesos de negocio por actor, en diagramas de piscinas, están en [`process-swimlanes.md`](process-swimlanes.md).

- **Actores:** el personal de la empresa usa la plataforma desde el navegador. El cliente final (reserva en línea) y los sistemas de terceros (API pública) están planificados.
- **Sistemas externos:** servidor de email (SMTP). WhatsApp y SMS existen como stubs.

## 3. Contenedores

| Contenedor | Tecnología | Responsabilidad |
|---|---|---|
| SPA | React 18, TypeScript, Vite, Tailwind v4, axios, react-router 7 | Interfaz del personal. Las páginas públicas se prerenderizan para SEO (`entry-server.tsx` + `scripts/prerender.mjs`). |
| Backend | Python 3.12, Django 5.2 LTS, DRF, simplejwt, drf-spectacular | API interna `/api/...`, reglas de negocio, auditoría y admin de Django. |
| Worker / beat | Celery 5.5 sobre Redis | Recordatorios de citas cada 10 minutos (`notifications.send_appointment_reminders`). Es el único trabajo asíncrono hoy. |
| Base de datos | PostgreSQL 16 | Base y esquema **compartidos**, con discriminador `organization_id`. Se usan constraints propios de Postgres, por ejemplo una exclusión `btree_gist` contra la doble reserva. |
| Redis | Redis 7 | Broker de Celery y caché de Django (`django-redis`), que también guarda los contadores del límite de intentos de login. |

## 4. Multitenancy (regla #1)

Estrategia del [ADR-001](adr-001-estrategia-multitenant.md): base y esquema compartidos, con `organization_id` en toda tabla de negocio. El diseño deja abierta una migración futura a un esquema por empresa.

```mermaid
sequenceDiagram
    autonumber
    participant SPA
    participant MW as CurrentOrganizationMiddleware
    participant Ctx as core.context (ContextVar)
    participant View as Vista DRF
    participant UC as Caso de uso
    participant ORM as TenantAwareManager
    participant DB as PostgreSQL

    SPA->>MW: GET /api/customers/ · Authorization: Bearer JWT
    MW->>MW: valida el JWT y obtiene user.organization_id
    Note over MW: nunca de headers, query ni body
    MW->>Ctx: tenant_scope(org_id)
    MW->>View: request
    View->>View: permisos: IsAuthenticated, HasPermission("customers:read"), ModuleActiveRequired
    View->>UC: ejecuta (organization = request.user.organization)
    UC->>ORM: Customer.objects...
    ORM->>Ctx: get_current_organization_id()
    ORM->>DB: WHERE organization_id = org_id
    DB-->>SPA: solo datos de su empresa
    MW->>Ctx: al salir restaura el contexto (incluso ante excepción)
```

- **`core.models.TenantAwareModel`:** todo modelo de negocio hereda de aquí. Tiene una FK obligatoria a `Organization`.
- **Manager por defecto `objects`:** es `TenantAwareManager` y **siempre** filtra por la organización del contexto. Sin contexto, no devuelve nada.
- **`all_objects`:** es `UnscopedManager`, que no filtra. Solo lo usan el superadministrador de plataforma, migraciones y tareas que fijan el tenant de forma explícita con `tenant_scope(...)`.
- **Tareas de sistema** como `send_appointment_reminders`: no hay usuario ni request, así que recorren todas las empresas con `all_objects` y filtran **explícitamente** con `organization=...` en cada consulta. Es el único uso legítimo del acceso sin filtro fuera del superadministrador.
- **Pruebas que lo garantizan:** `backend/tests/test_tenant_isolation.py` y `test_tenant_context.py`, más pruebas de aislamiento por app.

## 5. Backend: capas y organización

```mermaid
flowchart TB
    subgraph io["Capa de E/S"]
        urls["urls.py"] --> views["views.py<br/>ViewSets DRF"]
        views --> ser["serializers.py<br/>validación de formato"]
    end
    subgraph negocio["Capa de negocio"]
        uc["services.py<br/>casos de uso (…UseCase)"]
        motores["Motores<br/>scheduling/engine.py · reservas"]
        eventos["core.events<br/>bus de eventos de dominio"]
    end
    subgraph datos["Persistencia"]
        models["models.py<br/>TenantAwareModel"]
    end
    core["core/<br/>contexto tenant, permisos, excepciones,<br/>logging, paginación, búsqueda"]

    views --> uc
    uc --> motores
    uc --> models
    uc --> eventos
    uc -. "usa" .-> core
    views -. "usa" .-> core
```

Reglas de las capas:
- **Vistas y serializers no tienen reglas de negocio.** Validan formato, llaman a un caso de uso y serializan la respuesta.
- **Casos de uso.** Hay 29 clases `…UseCase` en `services.py`, por ejemplo `CreateAppointmentUseCase`, `TransitionAppointmentUseCase` y `OpenDentalRecordUseCase`. Cada uno:
  - recibe la organización y el actor autenticados;
  - aplica las reglas;
  - persiste en una transacción;
  - audita y emite eventos.
- **Estados.** Cambian solo por acciones explícitas (`/confirm/`, `/cancel/`, `/transition/`), nunca con `PATCH` del campo `status`. Una transición inválida lanza `ConflictError`.

### Estructura del backend

| Ruta | Contenido |
|---|---|
| `config/` | `settings/{base,dev,prod,test}.py`, `urls.py`, `celery.py` y `asgi/wsgi`. Todo secreto viene de variables de entorno (`python-decouple`). |
| `core/` | Transversal: `models.py` (tenant y borrado lógico), `context.py` (ContextVar de tenant y correlation-id), `middleware.py`, `permissions.py`, `exceptions.py` y `exception_handler.py`, `error_codes.py`, `logging.py`, `events.py`, `pagination.py`, `search.py`, `owner_access.py`, `business_time.py` y `modules/registry.py`. |
| `apps/` (core de negocio) | `authentication`, `organizations` (empresa y activación de módulos), `branches`, `users` (usuario propio, roles y `permissions_catalog.py`), `customers`, `services` (servicios y profesionales), `scheduling` (horarios, bloqueos y **motor de disponibilidad**), `appointments` (citas y **motor de reservas**), `payments`, `notifications`, `documents`, `tasks`, `search`, `reports`, `audit` y `clinical` (perfil clínico compartido entre módulos de salud). |
| `apps/modules/` | Módulos de rubro: `moto`, `laboratory`, `store`, `legal` y `dental`. |

### Motores independientes de la UI

- **Disponibilidad** (`apps/scheduling/engine.py`): recibe servicio, profesional, sede y fecha, y devuelve los huecos libres. Considera horario laboral, bloqueos, citas existentes y la zona horaria de la empresa. Ver [`availability-engine.md`](availability-engine.md).
- **Reservas** (`apps/appointments/services.py`): valida y crea la cita dentro de una transacción. La **restricción de exclusión en PostgreSQL** impide dos citas solapadas del mismo profesional, también bajo concurrencia real (`test_concurrency.py`). Reprogramar crea una cita nueva y deja la original como `rescheduled`. Ver [`booking-engine.md`](booking-engine.md).

## 6. Sistema de módulos

```mermaid
flowchart LR
    subgraph coremod["Core (siempre activo)"]
        C1["clientes · servicios · agenda · citas<br/>pagos · documentos · tareas · reportes · auditoría"]
        CL["clinical<br/>perfil clínico compartido"]
    end
    subgraph mods["Módulos de rubro (activables por empresa)"]
        M1["moto"]
        M2["laboratory"]
        M3["store"]
        M4["legal"]
        M5["dental"]
    end
    M1 --> C1
    M2 --> C1
    M3 --> C1
    M4 --> C1
    M5 --> C1
    M5 --> CL
```

- **Activación:** `ModuleActivation` registra, por organización, qué módulos tiene. Los códigos están en `ModuleCode` y el registro central en `core/modules/registry.py`.
- **Exposición:**
  - Cada módulo vive bajo `/api/modules/<código>/`.
  - `ModuleActiveRequired` responde **404 y no 403** si la empresa no tiene el módulo, para no revelar que existe.
  - El frontend oculta el menú y `ModuleRoute` redirige a la agenda.
- **Dependencias permitidas:** módulo → core. Nunca módulo → módulo. `apps/modules/dental/tests/test_architecture.py` lo verifica para Odontología.
- **Datos clínicos compartidos:** `apps/clinical` (`ClinicalProfile`, con número de historia clínica único por empresa) está en el core para que futuros módulos de salud lo reutilicen sin depender de `dental`.
- Detalle en [`module-system.md`](module-system.md).

## 7. Comunicación interna: eventos de dominio

`core/events.py` es un bus **síncrono y en proceso**. Desacopla quien dispara un hecho de quien reacciona.

| Emite | Eventos |
|---|---|
| `appointments` | `appointment.created`, `.confirmed`, `.cancelled`, `.rescheduled` |
| `payments` | `payment.registered` |
| `laboratory` | `lab_order.created`, `lab_test.sample_taken`, `lab_test.result_available`, `lab_result.validated` |
| `moto` / `store` | `work_order.created` / `order.created` |

- **Quién escucha hoy:** `apps/notifications/handlers.py`, para las notificaciones de cita. El handler crea la notificación y **envía el email en el acto**, sin pasar por Celery.
- **Cuándo se emite:** después del commit de la cita. Si el email falla, la cita ya está guardada y la notificación queda como `FAILED`. Si otro suscriptor lanza una excepción, el bus la registra como `error` y no rompe el flujo.
- **Uso futuro:** el mismo bus alimentará los webhooks salientes de la API pública (Fase 12B). Esos sí deben ir por Celery.

Los proveedores de notificación implementan la interfaz `NotificationProvider`, que se inyecta (DIP): `EmailProvider` es real; `WhatsAppProvider` y `SmsProvider` son stubs; `InternalProvider` alimenta el centro de notificaciones de la app.

## 8. Qué es síncrono y qué es asíncrono

**Síncrono** significa que quien llama espera la respuesta. **Asíncrono** significa que el trabajo se deja en una cola y quien lo dispara sigue sin esperar.

| Interacción | Tipo | Detalle |
|---|---|---|
| SPA → API | Síncrono | Request/respuesta HTTP. La pantalla muestra un estado de carga sin bloquear la interfaz. |
| Middleware → permisos → vista → caso de uso | Síncrono | Todo dentro del mismo request (WSGI: un hilo por request). |
| Caso de uso → PostgreSQL | Síncrono | Transacción explícita (`transaction.atomic`) donde hace falta atomicidad, como en la reserva. |
| Caso de uso → `AuditLog` | Síncrono | En el mismo request: no se pierde una acción auditada. |
| Caso de uso → bus de eventos → handlers | Síncrono | `core/events.py` llama a cada suscriptor en el mismo hilo. No es una cola. |
| Handler → proveedor de email (confirmación, cancelación, reprogramación) | **Síncrono** | Sale dentro del request, después del commit. Un servidor SMTP lento alarga la respuesta. |
| API → Redis | Síncrono | Solo caché de Django y límite de intentos (throttling). La API **no** encola tareas. |
| Celery beat → Redis → worker | **Asíncrono** | `send_appointment_reminders` cada 10 minutos. Es idempotente: no repite un recordatorio. |
| Worker → email (recordatorios) | Síncrono dentro del worker | El worker reutiliza `CreateNotificationUseCase`. |
| SPA → páginas de módulo | Asíncrono, carga diferida | `lazy()` descarga el código del módulo la primera vez que se abre. |
| Webhooks salientes (Fase 12B) | Asíncrono, planificado | Firmados con HMAC, con reintentos y backoff vía Celery. |

**Consecuencia de diseño:** el único trabajo en segundo plano hoy son los recordatorios. Mover las confirmaciones a Celery, encolándolas con `transaction.on_commit`, quitaría la espera del SMTP del request. Queda anotado como deuda en la sección 14.

## 9. Seguridad transversal

```mermaid
flowchart LR
    req["Request"] --> cid["CorrelationIdMiddleware<br/>request_id"]
    cid --> org["CurrentOrganizationMiddleware<br/>tenant"]
    org --> auth["JWTAuthentication"]
    auth --> perm["Permisos DRF<br/>IsAuthenticated · HasPermission · ModuleActiveRequired"]
    perm --> uc["Caso de uso"]
    uc --> audit[("AuditLog<br/>inmutable")]
    uc -- "excepción de dominio" --> eh["domain_exception_handler<br/>{code, message, details, request_id}"]
```

| Aspecto | Implementación | Documento |
|---|---|---|
| Autenticación | JWT (simplejwt): access de 15 min, refresh de 7 días con rotación y blacklist. Throttle de login de 10/min y 100/día. | [`auth-rbac.md`](auth-rbac.md) |
| Autorización | RBAC con permisos `recurso:accion` (`users/permissions_catalog.py`), mínimo privilegio. Los datos clínicos tienen permisos propios (`lab_results:*`, `dental_records:*`) que no se heredan del acceso general. | [`auth-rbac.md`](auth-rbac.md) |
| Auditoría | `AuditLog` inmutable desde la app. Registra acciones sensibles, lecturas de datos de salud (sin copiar su contenido), descargas, cambios de configuración y logins fallidos. | [`logging.md`](logging.md) |
| Errores | Taxonomía `DomainError` → `ValidationError` (400), `PermissionDeniedError` (403), `NotFoundError` (404), `ConflictError` (409) y `RateLimitExceededError` (429). Formato uniforme, sin trazas al cliente, con catálogo estable de códigos. | [`error-handling.md`](error-handling.md) |
| Logging | JSON con los niveles RFC 5424: timestamp, severidad, servicio, `organization_id`, `user_id` y `request_id`. Sin contraseñas, tokens ni datos clínicos. | [`logging.md`](logging.md) |
| Controles ISO 27001 / NIST CSF | Mapeo control por control. | [`security-iso27001.md`](security-iso27001.md) |

## 10. Frontend

```mermaid
flowchart TB
    main["main.tsx<br/>AuthProvider · Router · tema"] --> app["App.tsx<br/>rutas (49), páginas de módulo con lazy()"]
    app --> pub["PublicLayout<br/>portada, funcionalidades, login (prerender SEO)"]
    app --> prot["ProtectedRoute + ProtectedLayout<br/>AppLayout: SidebarNav · TopBar"]
    prot --> modr["ModuleRoute<br/>¿módulo activo?"]
    prot --> feat["features/&lt;dominio&gt;/<br/>páginas + api.ts + reglas puras"]
    modr --> feat
    feat --> ui["components/ui<br/>sistema de diseño"]
    feat --> hooks["hooks/<br/>useAsyncResource · useTheme · useModalA11y"]
    feat --> client["api/client.ts<br/>axios + JWT + refresh único"]
    client --> backend["/api/..."]
```

| Carpeta | Rol |
|---|---|
| `src/api/client.ts` | Cliente axios único. Añade el `Bearer`, y ante un 401 renueva el token **una sola vez** aunque fallen varias peticiones a la vez. |
| `src/features/<dominio>/` | Una carpeta por dominio, en espejo del backend. Contiene `api.ts` (llamadas tipadas), páginas y reglas de presentación puras y probadas (p. ej. `dentalRules.ts`, `agenda/timeGrid.ts`). |
| `src/components/ui/` | Sistema de diseño: `Button`, `Field`, `Table`, `Dialog`, `Drawer`, `ConfirmActionDialog`, `Tabs`, `SearchPicker`, `StatusBadge`, `Pagination`… Ver [`design-system.md`](design-system.md). |
| `src/components/navigation.ts` | Menú declarativo: cada ítem indica el módulo y el permiso que necesita. |
| `src/features/auth/` | `AuthContext` con la empresa, los módulos activos y los permisos efectivos (`GET /api/users/me/`). La interfaz **solo oculta**; quien autoriza es siempre el backend. |
| `src/routes/` | `ProtectedRoute`, `ModuleRoute` y los layouts público y privado. |
| `src/lib/` | Utilidades puras: errores sin jerga, formato, fechas con la zona horaria de la empresa, paginación. |
| `src/types/` | Contratos TypeScript de la API. |

- **Tema:** tokens de color en variables CSS (`html[data-theme]`), claro, oscuro o del sistema, con la preferencia guardada. Ningún componente define colores fijos.
- **Accesibilidad:** WCAG 2.1 AA, verificada con axe en 44 pantallas por cada tema.

## 11. Pruebas como parte de la arquitectura

```mermaid
flowchart TB
    e2e["E2E Playwright · 171<br/>flujos reales, axe, celular"]
    integ["Integración / API · pytest + APIClient<br/>permisos, aislamiento, auditoría"]
    unit["Unitarias · pytest (463 en total) + vitest (508)<br/>casos de uso, motores, reglas puras, componentes"]
    e2e --- integ --- unit
```

- El backend se prueba contra **PostgreSQL real**, nunca SQLite, porque los motores dependen de constraints de Postgres. Cobertura: 91 %.
- Las pruebas de arquitectura vigilan las dependencias permitidas entre módulos.
- La suite E2E crea sus propios datos y emite tokens dentro del contenedor, así que se puede repetir sin limpiar la base.
- Plan completo en [`test-plan.md`](test-plan.md).

## 12. Despliegue y operación

| Entorno | Cómo corre |
|---|---|
| Desarrollo | `docker compose up`: `db`, `redis`, `backend` (runserver, con el código montado como volumen), `celery` y `celery-beat`. El frontend corre con `npm run dev` (Vite, puerto 5173). `dev.py` no usa conexiones persistentes a la base, porque `runserver` abre un hilo por request. |
| Pruebas | `config.settings.test`, con base de datos de prueba aparte y media en un directorio temporal. |
| CI | `Jenkinsfile`, multibranch. `feature/*` corre integración, build, lint y pruebas; `staging` despliega automáticamente; `main` despliega con aprobación manual. También existe `.github/workflows/ci.yml` con las mismas variables. |
| Producción | **Planificado (Fase 14):** Nginx con TLS sirve el build estático y enruta `/api/` a gunicorn. Workers y beat separados. Backups cifrados ([`backup-strategy.md`](backup-strategy.md)). Ver [`deployment-strategy.md`](deployment-strategy.md). |

Configuración: todo secreto y credencial va por variables de entorno (`DB_*`, `REDIS_URL`, `DJANGO_MEDIA_ROOT`, `CORS_ALLOWED_ORIGINS`…). Nada sensible está en el código.

## 13. Decisiones y puntos de evolución

| Tema | Hoy | Evolución prevista |
|---|---|---|
| Aislamiento de datos | Discriminador `organization_id` | Esquema por empresa (django-tenants) si el volumen o la regulación lo exigen (ADR-001). |
| Varias sedes | La sede existe en el core; el expediente dental pertenece a la empresa, no a la sede. | Fase 16: varias sedes completas en el core (pospuesta, ya contemplada en el diseño). |
| API pública | Solo API interna | Fase 12B: `/api/public/v1/` con API keys/OAuth2, scopes, idempotencia y webhooks firmados. Hay que rehacerla, porque el código anterior se perdió (ver `CHANGELOG.md`). |
| Eventos | Bus en proceso, síncrono; el email de confirmación sale dentro del request | Confirmaciones y webhooks salientes vía Celery sobre los mismos eventos. |
| Almacenamiento de archivos | Disco local (`MEDIA_ROOT`) | Almacenamiento de objetos cambiando la configuración, sin cambiar código. |
| Hosting | Portabilidad Docker (ADR-000) | Vercel evaluado y no adoptado (ADR-002). |

## 14. Deuda técnica conocida

- **Cobertura bajo el umbral en control de acceso:** `core/owner_access.py` (59 %) y `core/permissions.py` (80 %).
- **Auditoría de dependencias manual:** el frontend quedó con 0 vulnerabilidades el 2026-12-21, pero `npm audit` y `pip-audit` todavía no corren en el CI, y `pip-audit` no se revisa desde el 2026-08-17. Ver [`security-iso27001.md`](security-iso27001.md).
- **Email síncrono en el request:** las confirmaciones de cita se envían antes de responder y no hay `EMAIL_TIMEOUT` configurado, así que un SMTP lento o caído alarga la reserva. Propuesta: encolarlas en Celery con `transaction.on_commit`.
- **Automatización pendiente:** las pruebas E2E y la auditoría de dependencias todavía no corren en el CI.
- **Producción:** Nginx, gunicorn y observabilidad (Sentry o equivalente) se definen en la Fase 14.
