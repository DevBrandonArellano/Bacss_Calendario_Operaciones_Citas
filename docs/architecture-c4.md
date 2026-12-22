# Modelo C4 de la plataforma

> Estado al 2026-12-21, verificado contra el código. Lo planificado se dibuja con **línea punteada**.
> El texto que explica las decisiones está en [`architecture.md`](architecture.md); aquí solo van los diagramas.

El [modelo C4](https://c4model.com) describe el sistema con cuatro niveles de zoom:

| Nivel | Pregunta que responde | Sección |
|---|---|---|
| 1. Contexto | ¿Quién usa el sistema y con qué otros sistemas habla? | [Nivel 1](#nivel-1--contexto) |
| 2. Contenedores | ¿Qué piezas se despliegan y cómo se comunican? | [Nivel 2](#nivel-2--contenedores) |
| 3. Componentes | ¿Qué hay dentro del backend y del frontend? | [Nivel 3](#nivel-3--componentes-del-backend) |
| 4. Código | ¿Cómo está hecho el aislamiento por empresa en las clases? | [Nivel 4](#nivel-4--código-aislamiento-por-empresa-y-datos-clínicos) |

Convenciones:
- Flecha continua: llamada **síncrona**, quien llama espera la respuesta.
- Flecha de puntos con la palabra «asíncrono»: se encola y quien la dispara sigue sin esperar.
- Azul: dentro del sistema.
- Gris: sistema externo.
- Rojo: frontera de seguridad o datos sensibles.

## Nivel 1 — Contexto

```mermaid
flowchart LR
    staff["👤 Personal de la empresa<br/><i>admin, recepción, profesionales</i><br/>Agenda, atiende y cobra"]
    cliente["👤 Cliente final<br/><i>planificado</i><br/>Reserva en línea"]
    tercero["🖥 Sistema de terceros<br/><i>planificado, Fase 12B</i><br/>ERP, apps externas"]
    sys["<b>Plataforma de Operaciones y Citas</b><br/>SaaS multiempresa y modular:<br/>citas, clientes, pagos y módulos por rubro"]
    smtp["✉ Servidor de email<br/>SMTP"]
    msg["💬 WhatsApp / SMS<br/><i>proveedores stub</i>"]

    staff -- "usa desde el navegador<br/>HTTPS" --> sys
    cliente -. "reserva<br/>HTTPS" .-> sys
    tercero -. "API pública v1<br/>API key / OAuth2" .-> sys
    sys -- "confirmaciones y recordatorios" --> smtp
    sys -. "mensajes" .-> msg

    classDef interno fill:#0b4f8a,stroke:#0b4f8a,color:#fff
    classDef externo fill:#8a8f98,stroke:#8a8f98,color:#fff
    classDef persona fill:#083a66,stroke:#083a66,color:#fff
    class sys interno
    class smtp,msg,tercero externo
    class staff,cliente persona
```

## Nivel 2 — Contenedores

```mermaid
flowchart TB
    staff["👤 Personal de la empresa"]

    subgraph plataforma["Plataforma de Operaciones y Citas"]
        spa["<b>SPA web</b><br/><i>React 18 · TypeScript · Vite</i><br/>Interfaz del personal;<br/>páginas públicas prerenderizadas"]
        nginx["<b>Proxy inverso</b><br/><i>Nginx · planificado, Fase 14</i><br/>TLS, estáticos, /api"]
        api["<b>API backend</b><br/><i>Django 5.2 · DRF · gunicorn</i><br/>Reglas de negocio, tenant,<br/>permisos y auditoría"]
        worker["<b>Worker</b><br/><i>Celery 5.5</i><br/>Envíos y tareas"]
        beat["<b>Planificador</b><br/><i>Celery beat</i><br/>Recordatorios cada 10 min"]
        db[("<b>Base de datos</b><br/><i>PostgreSQL 16</i><br/>Todas las empresas,<br/>separadas por organization_id")]
        redis[("<b>Broker y caché</b><br/><i>Redis 7</i>")]
        files[("<b>Archivos</b><br/><i>MEDIA_ROOT</i><br/>Documentos e imágenes")]
    end
    smtp["✉ Servidor de email"]

    staff -- "HTTPS" --> spa
    spa -- "JSON + JWT Bearer<br/>HTTPS" --> nginx
    nginx -. "proxy /api" .-> api
    api -- "SQL · ORM" --> db
    api -- "caché · throttling" --> redis
    api -- "lee y escribe" --> files
    api -- "confirmaciones · SMTP" --> smtp
    beat -. "asíncrono: encola cada 10 min" .-> redis
    redis -. "asíncrono: entrega la tarea" .-> worker
    worker -- "SQL" --> db
    worker -- "recordatorios · SMTP" --> smtp

    classDef interno fill:#0b4f8a,stroke:#0b4f8a,color:#fff
    classDef datos fill:#e8eef5,stroke:#0b4f8a,color:#10131a
    classDef externo fill:#8a8f98,stroke:#8a8f98,color:#fff
    classDef plan fill:#fff,stroke:#0b4f8a,stroke-dasharray:5 4,color:#10131a
    class spa,api,worker,beat interno
    class db,redis,files datos
    class smtp externo
    class nginx plan
```

Lo único asíncrono son los recordatorios (beat → Redis → worker). La API no encola tareas: envía las confirmaciones por SMTP dentro del request.

En desarrollo no hay Nginx: Vite sirve la SPA en `:5173` y Django corre con `runserver` en `:8000`.

## Nivel 3 — Componentes del backend

```mermaid
flowchart TB
    spa["SPA web"]

    subgraph api["API backend (Django + DRF)"]
        subgraph entrada["Entrada · core/middleware.py"]
            cid["CorrelationIdMiddleware<br/>request_id por request"]
            org["CurrentOrganizationMiddleware<br/>tenant desde el JWT"]
        end
        subgraph acceso["Control de acceso · core/permissions.py"]
            jwt["JWTAuthentication<br/>simplejwt · 15 min / 7 días"]
            perm["HasPermission<br/>recurso:accion (RBAC)"]
            mod["ModuleActiveRequired<br/>404 si el módulo no está activo"]
        end
        views["ViewSets por app<br/>views.py + serializers.py<br/>solo E/S"]
        subgraph negocio["Negocio · services.py"]
            uc["Casos de uso<br/>29 clases …UseCase"]
            disp["Motor de disponibilidad<br/>scheduling/engine.py"]
            res["Motor de reservas<br/>appointments/services.py"]
            bus["Bus de eventos<br/>core/events.py"]
            notif["Notificaciones<br/>CreateNotificationUseCase<br/>envía en el acto"]
        end
        subgraph transversal["Transversal · core/"]
            ctx["Contexto de tenant<br/>context.py · ContextVar"]
            mgr["TenantAwareManager<br/>filtra por organization_id"]
            audit["Auditoría<br/>AuditLog inmutable"]
            errh["Manejador de errores<br/>DomainError → HTTP"]
            reg["Registro de módulos<br/>modules/registry.py"]
        end
        tasks["Worker Celery<br/>notifications/tasks.py<br/>recordatorios"]
    end
    smtp["Servidor SMTP"]

    db[("PostgreSQL")]
    redis[("Redis")]

    spa -- "HTTPS JSON" --> cid --> org --> jwt --> perm --> mod --> views
    org -- "fija tenant" --> ctx
    views -- "invoca" --> uc
    uc --> disp
    uc --> res
    uc -- "emite" --> bus
    bus -- "llama, mismo hilo" --> notif
    notif -- "envía · SMTP" --> smtp
    uc -- "registra" --> audit
    uc -- "lanza DomainError" --> errh
    uc -- "consulta" --> mgr
    mgr -- "lee tenant" --> ctx
    mgr --> db
    audit --> db
    redis -. "asíncrono: entrega la tarea" .-> tasks
    tasks -- "reutiliza" --> notif
    mod -. "consulta" .-> reg

    classDef sens fill:#fbe9eb,stroke:#c1121f,color:#10131a
    classDef comp fill:#e8eef5,stroke:#0b4f8a,color:#10131a
    class org,ctx,mgr,perm,audit sens
    class cid,jwt,mod,views,uc,disp,res,bus,notif,errh,reg,tasks comp
```

### Organización en apps del backend

```mermaid
flowchart LR
    subgraph core["core/ · transversal"]
        c["tenant · permisos · errores · logging<br/>eventos · paginación · búsqueda · registro de módulos"]
    end
    subgraph apps["apps/ · core de negocio"]
        a1["authentication · users · organizations · branches"]
        a2["customers · services · scheduling · appointments"]
        a3["payments · notifications · documents · tasks"]
        a4["search · reports · audit"]
        a5["clinical<br/><i>perfil clínico compartido</i>"]
    end
    subgraph modules["apps/modules/ · activables por empresa"]
        m1["moto"]
        m2["laboratory"]
        m3["store"]
        m4["legal"]
        m5["dental"]
    end
    apps --> core
    modules --> apps
    m5 --> a5
```

Las flechas son dependencias permitidas: un módulo depende del core, nunca de otro módulo. `apps/modules/dental/tests/test_architecture.py` lo verifica para Odontología.

## Nivel 3 — Componentes del frontend

```mermaid
flowchart TB
    user["👤 Personal"]
    subgraph spa["SPA web (React)"]
        main["main.tsx<br/>arranque, tema, ErrorBoundary"]
        auth["AuthProvider<br/>empresa, módulos activos y permisos"]
        router["App.tsx · Router<br/>49 rutas, módulos con lazy()"]
        guards["ProtectedRoute · ModuleRoute<br/>sesión y módulo activo"]
        layout["AppLayout<br/>SidebarNav · TopBar · navigation.ts"]
        pub["Páginas públicas<br/>portada, funcionalidades, login<br/>prerender SSG para SEO"]
        features["features/&lt;dominio&gt;/<br/>páginas · reglas puras · api.ts"]
        ui["components/ui<br/>sistema de diseño accesible"]
        hooks["hooks/<br/>useAsyncResource · useTheme · useModalA11y"]
        lib["lib/<br/>errores sin jerga · formato · hora del negocio"]
        client["api/client.ts<br/>axios + Bearer + refresh único"]
        store["tokenStorage<br/>localStorage"]
    end
    api["API backend"]

    user --> main --> auth --> router
    router --> pub
    router --> guards --> layout --> features
    features --> ui
    features --> hooks
    features --> lib
    features -- "llamadas tipadas" --> client
    auth -- "GET /users/me/ · /organizations/me/" --> client
    client -- "lee y renueva tokens" --> store
    client -- "HTTPS JSON" --> api

    classDef comp fill:#e8eef5,stroke:#0b4f8a,color:#10131a
    classDef sens fill:#fbe9eb,stroke:#c1121f,color:#10131a
    class main,router,layout,pub,features,ui,hooks,lib comp
    class auth,guards,client,store sens
```

La interfaz solo **oculta** lo que el usuario no puede usar. La autorización real la hace siempre el backend.

## Nivel 4 — Código: aislamiento por empresa y datos clínicos

```mermaid
classDiagram
    direction TB
    class Organization {
        UUID id
        name
        timezone
        default_currency
    }
    class TenantAwareModel {
        <<abstract>>
        UUID id
        FK organization
        objects : TenantAwareManager
        all_objects : UnscopedManager
    }
    class TenantAwareManager {
        get_queryset()
        filtra por el tenant del contexto
        sin contexto devuelve none()
    }
    class UnscopedManager {
        get_queryset()
        sin filtro, solo plataforma
    }
    class Customer {
        first_name
        last_name
        document_number
    }
    class ClinicalProfile {
        clinical_record_number
        allergies
        current_medication
        personal_history
        legal_representative_name
    }
    class DentalRecord {
        opened_at
        opened_by
        opened_branch
        archive_status
    }
    class AuditLog {
        <<inmutable>>
        FK organization nullable
        action
        entity_type
        changes : JSON
        correlation_id
        save() sin update
        delete() PermissionError
    }

    TenantAwareModel --> Organization : organization
    TenantAwareModel ..> TenantAwareManager : objects
    TenantAwareModel ..> UnscopedManager : all_objects
    TenantAwareModel <|-- Customer
    TenantAwareModel <|-- ClinicalProfile
    TenantAwareModel <|-- DentalRecord
    ClinicalProfile "1" --> "1" Customer : customer
    DentalRecord "1" --> "1" ClinicalProfile : clinical_profile
    AuditLog --> Organization
```

- **Por qué este nivel muestra estas clases:** es donde se cumple la regla #1. Cualquier modelo de negocio que herede de `TenantAwareModel` queda filtrado por empresa sin que cada vista tenga que recordarlo.
- **`AuditLog`:** no hereda de `TenantAwareModel` porque admite eventos de plataforma sin empresa. Su manager replica el mismo filtro y además impide modificar o borrar registros.
- **Datos clínicos:** viven en `ClinicalProfile`, en el core, para que otros módulos de salud los reutilicen. En la auditoría, `changes` guarda solo **qué campos** del perfil clínico cambiaron, nunca su contenido; en datos no clínicos, como las notas de una cita, guarda el valor anterior y el nuevo.
