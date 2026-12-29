# Appointments Integration API

**ISWZ3104 · Integración de Sistemas · Semana 3** — Diseño de una API REST como contrato de integración (OpenAPI + Postman).

Dominio: **citas** (médicas y de servicios en general), sobre la plataforma multiempresa *Operaciones_Citas*.

```
Semana3_API_REST/
├── openapi.yaml                        ← contrato (OpenAPI 3.0.3): 10 operaciones, 21 schemas, 66 ejemplos
├── README.md                           ← este documento
└── postman/
    └── API.postman_collection.json     ← 22 requests (11 de éxito + 11 de error), cada uno con tests
```

**Índice:** [1. Problema](#1-problema-de-integración) · [2. Sistemas](#2-sistemas-involucrados) ·
[3. Recursos](#3-recursos-principales-del-dominio) · [4. Endpoints](#4-tabla-de-endpoints) ·
[5. Operaciones en detalle](#5-operaciones-en-detalle) · [6. Errores](#6-modelo-común-de-error) ·
[7. Decisiones de diseño](#7-decisiones-de-diseño-justificadas) · [8. Proceso contract-first](#8-proceso-contract-first-seguido) ·
[9. Cómo probarlo](#9-cómo-probarlo) · [10. Autoevaluación](#10-autoevaluación-frente-a-la-rúbrica) ·
[11. Reflexión final](#11-reflexión-final)

---

## 1. Problema de integración

Un consultorio o clínica gestiona su agenda en nuestra plataforma, pero sus pacientes reservan desde
otros canales: el portal web de la clínica, una app móvil o el CRM de una aseguradora. Hoy esos
canales no pueden saber qué horarios están libres ni registrar una cita sin que alguien la copie a
mano, lo que produce dobles reservas y citas perdidas. La API permite que esos sistemas consulten
disponibilidad y reserven, reprogramen o cancelen citas directamente, con la agenda como única fuente de verdad.

## 2. Sistemas involucrados

| Rol | Sistema | Qué hace con la API |
|---|---|---|
| **Proveedor** | Plataforma de Gestión de Citas (*Operaciones_Citas*) | Expone servicios, disponibilidad, clientes y citas de una organización. |
| **Consumidor 1** | Portal web / app móvil de reservas de la clínica | El paciente elige servicio y horario, reserva, reprograma o cancela. |
| **Consumidor 2** | CRM de una aseguradora | Registra afiliados como clientes y consulta su historial de citas. |

Flujo principal de integración (reserva desde el portal):

```mermaid
sequenceDiagram
    autonumber
    actor P as Paciente
    participant C as Portal de reservas<br/>(consumidor)
    participant API as Appointments API<br/>(proveedor)
    P->>C: Elige "Consulta general" y fecha
    C->>API: GET /availability?service_id=…&date=2026-11-10
    API-->>C: 200 { slots: [09:00, 09:30, …] }
    P->>C: Elige 09:00
    C->>API: POST /appointments  (Idempotency-Key)
    alt Horario aún libre
        API-->>C: 201 Created + Location + Appointment(pending)
        C-->>P: "Cita reservada"
    else Otro sistema lo ocupó antes
        API-->>C: 409 appointment.slot_unavailable
        C->>API: GET /availability (recarga)
        C-->>P: "Ese horario se acaba de ocupar, elige otro"
    end
```

## 3. Recursos principales del dominio

| Recurso | Descripción | Rutas |
|---|---|---|
| `Service` | Lo que se puede reservar (consulta, toma de muestra…), con duración y precio. | `/services`, `/services/{service_id}` |
| `Availability` | Recurso de solo lectura, calculado: horarios libres de un servicio en una fecha. | `/availability` |
| `Customer` | Persona que recibe el servicio (paciente). | `/customers`, `/customers/{customer_id}` |
| `Appointment` | Cita: quién, qué servicio, con quién, cuándo y en qué estado. | `/appointments`, `/appointments/{appointment_id}` |
| `Cancellation` | Sub-recurso de la cita: la cancelación con su motivo y fecha. | `/appointments/{appointment_id}/cancellation` |

Relaciones: una `Appointment` referencia a un `Customer`, un `Service`, un profesional (`employee_id`) y
una sucursal (`branch_id`). Ciclo de vida de `Appointment.status`:

```mermaid
stateDiagram-v2
    [*] --> pending: POST /appointments
    pending --> confirmed
    confirmed --> waiting
    waiting --> in_progress
    confirmed --> in_progress
    in_progress --> completed
    pending --> cancelled: POST …/cancellation
    confirmed --> cancelled: POST …/cancellation
    waiting --> cancelled: POST …/cancellation
    pending --> no_show
    confirmed --> no_show
    confirmed --> rescheduled
    rescheduled --> pending
    completed --> [*]
    cancelled --> [*]
    no_show --> [*]
```

## 4. Tabla de endpoints

| Método | Endpoint | Descripción | Éxito | Errores |
|---|---|---|---|---|
| GET | `/services` | Listar servicios reservables | 200 | 400, 401, 500 |
| GET | `/services/{service_id}` | Consultar un servicio | 200 | 401, 404, 500 |
| GET | `/availability` | Consultar horarios libres | 200 | 400, 401, 404, 422, 500 |
| POST | `/customers` | Registrar cliente | 201 | 400, 401, 409, 500 |
| GET | `/customers/{customer_id}` | Consultar cliente | 200 | 401, 404, 500 |
| POST | `/appointments` | Reservar cita | 201 | 400, 401, 404, 409, 422, 500 |
| GET | `/appointments` | Buscar citas (filtros, orden, paginación) | 200 | 400, 401, 500 |
| GET | `/appointments/{appointment_id}` | Consultar cita | 200 | 401, 404, 500 |
| PATCH | `/appointments/{appointment_id}` | Reprogramar o modificar cita | 200 | 400, 401, 404, 409, 412, 422, 500 |
| POST | `/appointments/{appointment_id}/cancellation` | Cancelar cita | 201 | 400, 401, 404, 409, 412, 500 |

Base URL: `http://localhost:8000/api/public/v1` (backend) · `http://127.0.0.1:4010` (mock del contrato).

**Parámetros:**

| Tipo | Parámetro | Dónde | Uso |
|---|---|---|---|
| Path | `service_id`, `customer_id`, `appointment_id` | rutas de un recurso concreto | Identifican **un** recurso. |
| Query | `service_id`, `date`, `branch_id`, `employee_id` | `GET /availability` | Parámetros del cálculo de disponibilidad. |
| Query | `customer_id`, `status`, `date_from`, `date_to` | `GET /appointments` | **Filtrar**. |
| Query | `ordering` (`start_at`, `-start_at`, `created_at`, `-created_at`) | `GET /appointments` | **Ordenar**. |
| Query | `page`, `page_size` (máx. 50) | listados | **Paginar**. |
| Header | `Authorization: ApiKey …` | todas | Identifica al consumidor y su organización. |
| Header | `Idempotency-Key` | `POST /customers`, `POST /appointments` | Reintentos seguros. |
| Header | `If-Match` | `PATCH` y cancelación | Concurrencia optimista. |

## 5. Operaciones en detalle

### `POST /appointments` — Reservar una cita

| | |
|---|---|
| **Propósito** | Crear una cita nueva en estado `pending`. |
| **Método** | `POST`: crea un recurso nuevo cuyo `id` asigna el proveedor. |
| **Parámetros** | Header opcional `Idempotency-Key`. |
| **Body** | `AppointmentCreate` (obligatorios: `customer_id`, `service_id`, `start_at`). |
| **Éxito** | `201 Created` + `Location: /appointments/{id}` + `Appointment`. |
| **Errores** | `400` formato · `404` cliente/servicio inexistente · `409` horario ocupado o clave de idempotencia reutilizada · `422` fuera de jornada, fecha pasada o servicio inactivo. |

```json
// Request
{
  "customer_id": "5e4d3c2b-1a09-4f8e-9d7c-6b5a4e3d2c1b",
  "service_id": "7b1e2c90-4f7a-4c43-9a0e-1f2d3c4b5a60",
  "employee_id": "3f9a1d22-6c4b-4e8f-b0a1-5d6e7f8a9b01",
  "start_at": "2026-11-10T09:00:00-05:00",
  "notes": "Primera consulta, trae exámenes previos."
}
// Response 201
{
  "id": "9d8c7b6a-5f4e-4d3c-2b1a-0f9e8d7c6b5a",
  "customer_id": "5e4d3c2b-1a09-4f8e-9d7c-6b5a4e3d2c1b",
  "service_id": "7b1e2c90-4f7a-4c43-9a0e-1f2d3c4b5a60",
  "employee_id": "3f9a1d22-6c4b-4e8f-b0a1-5d6e7f8a9b01",
  "branch_id": "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
  "start_at": "2026-11-10T09:00:00-05:00",
  "end_at": "2026-11-10T09:30:00-05:00",
  "duration_minutes": 30,
  "status": "pending",
  "payment_status": "unpaid",
  "price": { "amount": "25.00", "currency": "USD" },
  "notes": "Primera consulta, trae exámenes previos.",
  "cancellation": null,
  "created_at": "2026-10-29T15:10:00Z",
  "updated_at": "2026-10-29T15:10:00Z"
}
```

### `GET /appointments/{appointment_id}` — Consultar una cita

| | |
|---|---|
| **Propósito** | Obtener el estado actual de una cita. |
| **Método** | `GET`: lectura segura e idempotente. |
| **Parámetros** | Path `appointment_id` (UUID). |
| **Éxito** | `200 OK` + `Appointment` + cabecera `ETag` (versión para `If-Match`). |
| **Errores** | `401`, `404` (inexistente o de otra organización). |

### `GET /appointments` — Buscar citas

| | |
|---|---|
| **Propósito** | Listar citas por cliente, estado o rango de fechas. |
| **Método** | `GET` sobre la colección; los criterios van en la query porque **filtran**, no identifican. |
| **Parámetros** | `customer_id`, `status`, `date_from`, `date_to`, `ordering`, `page`, `page_size`. |
| **Éxito** | `200 OK` + `AppointmentPage` (`count`, `page`, `page_size`, `next`, `previous`, `results`). |
| **Errores** | `400` (p. ej. `status` fuera del enum), `401`. Sin resultados es `200` con `results: []`, **no** `404`. |

### `PATCH /appointments/{appointment_id}` — Reprogramar o modificar

| | |
|---|---|
| **Propósito** | Cambiar horario, profesional o notas de una cita `pending`/`confirmed`. |
| **Método** | `PATCH`: modificación **parcial** (ver decisión 4). |
| **Parámetros** | Path `appointment_id`; header opcional `If-Match`. |
| **Body** | `AppointmentUpdate` (al menos un campo): `{"start_at": "2026-11-10T10:00:00-05:00"}`. |
| **Éxito** | `200 OK` + cita actualizada + nuevo `ETag`. |
| **Errores** | `409` nuevo horario ocupado o estado terminal · `412` la cita cambió desde que se leyó · `422` fuera de jornada. |

### `POST /appointments/{appointment_id}/cancellation` — Cancelar

| | |
|---|---|
| **Propósito** | Registrar la cancelación con su motivo. |
| **Método** | `POST`: crea el sub-recurso `cancellation` (ver decisión 1). |
| **Body** | `CancellationCreate`: `{"reason": "El paciente no puede asistir por viaje."}`. |
| **Éxito** | `201 Created` + cita en estado `cancelled` con `cancellation.reason` y `cancellation.cancelled_at`. |
| **Errores** | `404` · `409` la cita ya está `completed`/`cancelled` · `412` versión obsoleta. |

Las demás operaciones (`/services`, `/availability`, `/customers`) están documentadas con el mismo nivel de
detalle (descripción, parámetros, body, respuestas y ejemplos) en `openapi.yaml`.

## 6. Modelo común de error

Todas las respuestas 4xx/5xx usan el schema `Error`. El 400 lo extiende (`ValidationError`) para listar **todos**
los campos inválidos de una vez:

```json
// 409 — schema Error
{
  "code": "appointment.slot_unavailable",
  "message": "El horario seleccionado ya no está disponible.",
  "details": { "employee_id": "3f9a1d22-…", "start_at": "2026-11-10T09:00:00-05:00" },
  "request_id": "8e2a6c4d-1f3b-4a5c-9d7e-0b1c2d3e4f5a"
}
// 400 — schema ValidationError (allOf Error)
{
  "code": "request.validation_failed",
  "message": "Uno o más campos son inválidos.",
  "details": { "fields": [
    { "field": "first_name", "issue": "Campo obligatorio." },
    { "field": "email", "issue": "Debe ser un correo electrónico válido." }
  ] },
  "request_id": "6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d"
}
```

| Campo | Uso |
|---|---|
| `code` | Estable, legible por máquina (`recurso.motivo`). El consumidor programa su lógica contra este campo. |
| `message` | Texto para humanos; puede cambiar de redacción sin romper a nadie. |
| `details` | Datos estructurados opcionales (campos inválidos, valores en conflicto). |
| `request_id` | Identificador de correlación; igual a la cabecera `X-Request-Id`. Permite a soporte encontrar el log exacto. |

### Catálogo de códigos de error

| HTTP | `code` | Cuándo | Qué debe hacer el consumidor |
|---|---|---|---|
| 400 | `request.validation_failed` | El body o los parámetros no cumplen el schema. | Corregir los campos de `details.fields`. |
| 401 | `auth.invalid_credentials` | Credencial ausente, inválida o revocada. | Revisar/rotar la API key. |
| 404 | `resource.not_found` | No existe **o pertenece a otra organización**. | Verificar el identificador. |
| 409 | `appointment.slot_unavailable` | Otro sistema ocupó el horario. | Recargar `/availability` y ofrecer otro horario. |
| 409 | `appointment.invalid_state_transition` | La cita está en un estado que no lo permite. | Consultar la cita y mostrar su estado. |
| 409 | `customer.duplicate_document` | Ya existe un cliente con ese documento. | Buscar y reutilizar el cliente existente. |
| 409 | `idempotency.key_reused` | Misma `Idempotency-Key` con otro body. | Generar una clave nueva por operación. |
| 412 | `resource.version_mismatch` | `If-Match` no coincide con la versión actual. | Releer la cita (`GET`) y decidir de nuevo. |
| 422 | `appointment.outside_working_hours` | Fuera de la jornada del profesional. | Elegir un horario devuelto por `/availability`. |
| 422 | `appointment.in_the_past` | Fecha/hora ya pasada. | Corregir la fecha. |
| 422 | `service.inactive` | El servicio no admite reservas. | Ofrecer otro servicio. |
| 500 | `server.internal_error` | Falla inesperada; sin detalles internos. | Reintentar con backoff; reportar `request_id`. |

Criterio general: **4xx = el consumidor puede hacer algo distinto**; **5xx = el problema es del proveedor**.
`409` = "era válido pero el estado cambió" (reintentar con otros datos puede funcionar); `422` = "esto nunca va a
funcionar así" (hay que corregir la entrada).

## 7. Decisiones de diseño justificadas

1. **La cancelación es un sub-recurso (`POST /appointments/{id}/cancellation`), no `DELETE` ni `/cancelAppointment`.**
   Una cita cancelada no desaparece: hay que conservarla para el historial, la facturación y las estadísticas de
   ausencias, así que `DELETE` mentiría sobre lo que pasa. `/cancelAppointment` es un procedimiento, no un recurso.
   Modelar la cancelación como algo que se *crea* (con motivo y fecha) usa `POST` en su sentido correcto y
   responde `201`.

2. **El consumidor envía solo `start_at`; `end_at`, `duration_minutes` y `price` los calcula el proveedor.**
   Son reglas del negocio (la duración y el precio dependen del servicio). Si el consumidor los enviara, podría
   reservar 5 minutos para una consulta de 30 o fijar su propio precio. Por eso son `readOnly`: aparecen en la
   respuesta, no se aceptan en el request. Request y response tienen schemas distintos
   (`AppointmentCreate`/`AppointmentUpdate` vs `Appointment`) por la misma razón.

3. **Distinguimos `409 Conflict` de `422 Unprocessable Entity`.** El `409` significa "tu solicitud era válida, pero
   el estado cambió" (otro usuario tomó el horario entre tu consulta y tu reserva): conviene recargar disponibilidad.
   El `422` significa "esto nunca va a funcionar así" (horario fuera de jornada): reintentar no sirve. La distinción
   le dice al consumidor *qué hacer*, no solo que falló.

4. **`PATCH` y no `PUT` para reprogramar.** Reprogramar cambia uno o dos campos. Con `PUT` el consumidor tendría que
   reenviar la cita completa, incluidos campos que no controla (`status`, `price`), y un campo omitido se
   interpretaría como borrado.

5. **Concurrencia optimista con `ETag` / `If-Match` → `412`.** La recepción de la clínica y el portal del paciente
   pueden modificar la misma cita a la vez. Sin control, el último en escribir pisa al otro sin saberlo (*lost
   update*). Con `If-Match`, el segundo recibe `412` y relee la cita antes de decidir. Es opcional para no complicar
   a consumidores simples.

6. **`Idempotency-Key` en las creaciones.** Si la red se corta después de que el proveedor creó la cita pero antes de
   que llegue la respuesta, el consumidor no sabe si reintentar. Con la misma clave, el reintento devuelve la cita
   original en lugar de duplicarla; con la misma clave y otro body, `409 idempotency.key_reused`.

7. **Identificadores UUID opacos y fechas RFC 3339 con zona horaria.** Los UUID no revelan cuántas citas tiene la
   organización ni permiten adivinar IDs ajenos (`/appointments/1`, `/2`…). La zona horaria explícita evita el error
   clásico de integración en el que cada lado interpreta "09:00" en un huso distinto.

8. **Montos como `Money { amount: "25.00", currency: "USD" }`.** El string decimal evita errores de redondeo de punto
   flotante (`0.1 + 0.2 ≠ 0.3`) y la moneda explícita evita suponerla.

9. **La organización (tenant) sale de la credencial, nunca del body.** No existe `organization_id` en ningún request:
   un consumidor no puede, ni por error ni a propósito, tocar datos de otra empresa. Por eso un recurso de otra
   organización responde `404` y no `403`: un `403` confirmaría que el recurso existe.

10. **Búsqueda sin resultados = `200` con lista vacía; paginación con `next`/`previous`.** "No hay citas que cumplan
    el filtro" es una respuesta válida, no un error. Los enlaces de paginación evitan que el consumidor tenga que
    reconstruir URLs, y `page_size` máximo 50 protege al proveedor de consultas enormes.

11. **`snake_case` en todo el contrato y códigos de error con forma `recurso.motivo`.** Es la convención del resto de
    la plataforma; el prefijo del código indica qué recurso falló sin leer el mensaje.

## 8. Proceso contract-first seguido

| Paso del enfoque recomendado | Cómo se aplicó |
|---|---|
| 1. Comprender el problema | Dobles reservas por canales desconectados (§1). |
| 2. Identificar sistemas | Proveedor + 2 consumidores con necesidades distintas (§2). |
| 3. Identificar recursos | 5 recursos como **sustantivos**; la cancelación como sub-recurso, no como verbo (§3). |
| 4. Diseñar operaciones | Método HTTP según el efecto, no según la conveniencia (§4, §5). |
| 5. Diseñar request/response | Schemas distintos para crear, modificar y leer; campos calculados `readOnly` (§7.2). |
| 6. Diseñar errores | Catálogo cerrado de `code` con la acción esperada del consumidor (§6). |
| 7. Formalizar con OpenAPI | `openapi.yaml`: schemas, parámetros, cabeceras, respuestas y ejemplos en `components` y reutilizados vía `$ref`. |
| 8. Validar el contrato | Todas las `$ref` resuelven, `operationId` únicos, parámetros de ruta coinciden con la URL y **los 66 ejemplos validan contra su schema**. |
| 9. Importar en Postman | Colección con 22 requests, cada una con tests de código HTTP y de schema (§9). |

El contrato se diseñó desde la necesidad del consumidor, no a partir del código existente: es el punto de partida
para la implementación, no la documentación de algo ya hecho.

## 9. Cómo probarlo

### Postman (sin backend)

1. **Import** → `openapi.yaml`. Postman reconoce las 10 operaciones (en *View import settings* → *Folder
   organization: Tags* las agrupa por recurso).
2. **Import** → `postman/API.postman_collection.json` para la colección preparada.
3. Cada request trae en *Examples* **todas** las respuestas que define el contrato (165 en total), de éxito y de
   error. Así se puede revisar el contrato completo sin servidor.

| Carpeta | Requests |
|---|---|
| **1. Flujo de reserva** (11) | listar servicios → consultar servicio → disponibilidad → registrar cliente → consultar cliente → reservar (con profesional) → reservar (mínimo) → consultar cita → buscar citas (filtros + orden + paginación) → reprogramar → cancelar |
| **2. Escenarios de error** (11) | 400 body inválido · 401 sin credencial · 404 cita inexistente · 404 cliente inexistente · 409 horario ocupado · 409 idempotencia · 409 reprogramar a horario ocupado · 409 cancelar completada · 412 versión obsoleta · 422 fuera de jornada · 422 fecha pasada |

Cada request tiene tests que verifican:
- el **código HTTP** esperado;
- que el **body cumpla el schema del contrato** (`pm.response.to.have.jsonSchema`);
- en los errores, que traiga `code`, `message` y `request_id`;
- en los de creación, la cabecera `Location`, y el estado resultante de la cita.

Variables de colección: `baseUrl`, `api_key`, `service_id`, `customer_id`, `appointment_id`, `etag`. Las requests de
creación guardan el `id` devuelto y *Consultar cita* guarda el `ETag` para las siguientes.

### Ejecutar contra un mock del contrato

```bash
npx @stoplight/prism-cli mock openapi.yaml      # http://127.0.0.1:4010
```

Prism valida cada request contra el contrato (rechaza bodies inválidos o la falta de credencial) y devuelve los
ejemplos definidos. Las requests de error envían `Prefer: code=409, example=slot_unavailable` para pedir una
respuesta concreta. Con el mock levantado, **Run collection** ejecuta las 22 requests con sus tests. Para el backend
real basta con cambiar `baseUrl` a `http://localhost:8000/api/public/v1`.

### Validar la especificación

```bash
npx @redocly/cli lint openapi.yaml
```

### Evolución del contrato

La versión va en la ruta (`/api/public/v1`). Dentro de `v1` solo se permiten cambios compatibles (campos opcionales
nuevos, endpoints nuevos, códigos de error nuevos). Renombrar o quitar un campo, cambiar un tipo o volver
obligatorio algo opcional es un cambio incompatible y va a `v2`, manteniendo `v1` durante el período de deprecación.

## 10. Autoevaluación frente a la rúbrica

| Criterio | Peso | Evidencia |
|---|---|---|
| **A. Modelado REST** | 25 % | 5 recursos con nombres en plural y sin verbos; sub-recurso `cancellation`; GET/POST/PATCH según su semántica; 3 path params y 13 query params, separando identificar (path) de filtrar, ordenar y paginar (query). |
| **B. Contrato de datos** | 20 % | 21 schemas en `components` reutilizados con `$ref`/`allOf`; schemas separados para crear, modificar y leer; `readOnly`, `required`, `enum`, `pattern`, `minLength`, `nullable`; `snake_case` consistente; tipos de dominio (`Money`, fechas RFC 3339). |
| **C. Respuestas y errores** | 15 % | 200/201 según la operación; 400/401/404/409/412/422/500 con criterio explícito; modelo `Error` único + `ValidationError`; catálogo de 12 códigos con la acción esperada del consumidor. |
| **D. Especificación OpenAPI** | 25 % | OpenAPI 3.0.3 con `info` (contacto, licencia), `externalDocs`, `servers`, `tags`, `security`, `paths`; `components` con schemas, parameters, headers, responses y examples; 66 ejemplos (con nombre cuando hay variantes), todos validados contra su schema. |
| **E. Postman y documentación** | 15 % | 22 requests en 2 carpetas, con variables, autenticación a nivel colección, tests de código y de schema, y 165 ejemplos guardados; README con contexto, diagramas, endpoints, 11 decisiones justificadas y reflexión. |

## 11. Reflexión final

> **¿Qué ventaja obtiene el sistema consumidor al disponer de un contrato OpenAPI antes de que el proveedor haya
> terminado de implementar la API?**

La ventaja principal es que **el consumidor deja de depender del calendario del proveedor**. El equipo del portal
de reservas puede construir hoy su pantalla de selección de horarios contra un mock generado desde
`openapi.yaml`, con respuestas que tienen exactamente la forma que tendrá la API real. Cuando el backend esté listo
solo cambia `baseUrl`; no hay que rehacer la integración.

Pero el contrato le da algo más valioso que poder empezar antes: le obliga a **decidir ahora cómo va a reaccionar
ante cada resultado**. El contrato dice que reservar puede devolver `409 appointment.slot_unavailable`, así que el
equipo del portal diseña desde el principio el mensaje "ese horario se acaba de ocupar, elige otro" y la recarga
de disponibilidad. Sin contrato, ese caso aparece en producción, el día que dos pacientes reservan el mismo
horario a la vez. Es decir, los errores se convierten en requisitos del consumidor en lugar de sorpresas.

Además, el contrato es un **acuerdo verificable** y no una conversación: si el proveedor implementa un campo con
otro nombre o devuelve `200` donde prometió `201`, los mismos tests de esta colección fallan al apuntarlos al
backend real, sin discutir quién entendió mal.

> **¿Qué necesita conocer el consumidor y qué puede ignorar del proveedor?**

| El consumidor necesita conocer | El consumidor puede ignorar |
|---|---|
| Los recursos y sus rutas | Que el backend es Django y la base PostgreSQL |
| Qué método usar para cada operación | Que la doble reserva se evita con una *exclusion constraint* en la base de datos |
| Qué enviar (schemas de request, campos obligatorios) | Que fecha y hora se guardan en columnas separadas |
| Qué recibirá (schemas de response, estados posibles) | Cómo se calcula la disponibilidad (horarios, pausas, feriados) |
| Qué errores pueden ocurrir y qué hacer ante cada uno | Cómo se aíslan los datos entre empresas |
| Cómo autenticarse y qué cabeceras usar | Dónde y cómo se registran logs y auditoría |

Todo lo de la columna derecha puede cambiar mañana sin que el consumidor se entere, mientras el contrato se mantenga.
