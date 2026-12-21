# Procesos de negocio por piscinas (swimlanes)

> Estado al 2026-12-21. Las reglas salen del código: `VALID_TRANSITIONS` (citas), `VALID_LAB_TEST_TRANSITIONS` (laboratorio), los casos de uso y los permisos del catálogo RBAC.
> La arquitectura técnica está en [`architecture.md`](architecture.md) y [`architecture-c4.md`](architecture-c4.md).

Cada **piscina** es un actor (una persona con su rol, o una parte del sistema). Las flechas que cruzan de una piscina a otra son los traspasos de trabajo, que es donde suele haber esperas o errores.

## 1. Ciclo de vida de una cita (core, todos los rubros)

```mermaid
flowchart LR
    subgraph C["👤 Cliente"]
        direction LR
        c1([Pide una cita<br/>por teléfono o en persona])
        c2[Recibe la confirmación]
        c3[Recibe el recordatorio]
        c4{¿Llega?}
        c5([Paga y se va])
    end

    subgraph R["🧑‍💼 Recepción · appointments:write · payments:write"]
        direction LR
        r1[Busca al cliente<br/>o lo registra]
        r2[Elige servicio, profesional<br/>y un hueco libre]
        r3[Confirma la cita]
        r4[Marca «No asistió»]
        r5[Registra el pago<br/>total o parcial]
        r6[Reprograma o cancela<br/>con confirmación]
    end

    subgraph P["🩺 Profesional"]
        direction LR
        p1[Inicia la atención<br/>«En proceso»]
        p2[Atiende<br/>+ operación del módulo]
        p3[Marca «Completada»]
    end

    subgraph S["⚙️ Plataforma · API"]
        direction LR
        s1[[Motor de disponibilidad<br/>calcula huecos libres]]
        s2[[Motor de reservas<br/>constraint anti doble reserva]]
        s3[(Cita «Pendiente»<br/>+ AuditLog)]
        s4[(«Confirmada»)]
        s5[(Recalcula payment_status<br/>Pagada / Parcial)]
        s6{{409: el hueco ya<br/>se reservó}}
        n1[Envía el email de confirmación<br/>en el mismo request · síncrono]
    end

    subgraph N["⏱️ Worker Celery · asíncrono"]
        direction LR
        n2[Beat encola la tarea<br/>cada 10 min]
        n3[El worker envía el<br/>recordatorio una sola vez]
    end

    c1 --> r1 --> r2
    r2 -- "pide huecos" --> s1 -- "huecos" --> r2
    r2 -- "reserva" --> s2
    s2 -- "otro la tomó antes" --> s6 -- "elige otro" --> r2
    s2 -- "ok" --> s3 --> r3 --> s4
    s3 -- "evento" --> n1
    s4 -- "evento" --> n1
    n1 --> c2
    n2 -. "asíncrono: Redis → worker" .-> n3 --> c3
    c3 --> c4
    c4 -- "no" --> r4
    c4 -- "sí" --> p1 --> p2 --> p3
    p3 --> r5 --> s5 --> c5
    r3 -. "el cliente pide cambio" .-> r6
```

**Reglas que el diagrama respeta**
- **Estados válidos:**
  - Pendiente → Confirmada, Cancelada o No asistió.
  - Confirmada → En espera, En proceso, Cancelada, Reprogramada o No asistió.
  - En espera → En proceso o Cancelada.
  - En proceso → Completada.
  - Cualquier otro paso responde `409`.
- **Reprogramar** crea una cita nueva y deja la original como «Reprogramada», para conservar el historial.
- **Doble reserva:** dos recepcionistas pueden ver el mismo hueco libre, pero la restricción de exclusión de PostgreSQL deja pasar solo a uno. El otro recibe un aviso claro y elige otro hueco. Lo cubren `test_concurrency.py` y el E2E `citas.spec.ts`.
- **Síncrono y asíncrono:**
  - Reservar, confirmar, cobrar y el email de confirmación ocurren dentro del request. El email sale después de guardar la cita: si falla, la cita queda creada y la notificación se marca como fallida.
  - Solo el recordatorio es asíncrono: beat lo encola cada 10 minutos y el worker lo envía.
- **El pago** puede registrarse en cualquier momento, también como anticipo. La cita calcula sola si está pagada, parcialmente pagada o reembolsada.
- **«Operación del módulo»:** depende del rubro.
  - Taller: orden de trabajo.
  - Laboratorio: pedido.
  - Tienda: pedido.
  - Legal: caso.
  - Odontología: expediente; la atención clínica llega en la Fase 17.2.

## 2. Pedido de laboratorio con separación de funciones

```mermaid
flowchart LR
    subgraph PA["👤 Paciente"]
        direction LR
        a1([Llega con la orden médica])
        a2([Recibe sus resultados])
    end

    subgraph RE["🧑‍💼 Recepción / Admin del laboratorio"]
        direction LR
        e1[Registra al paciente<br/>y crea el pedido con sus pruebas]
        e2[Marca «Esperando<br/>toma de muestra»]
        e3[Entrega el resultado<br/>«Entregado»]
    end

    subgraph BQ["🔬 Bioquímica · lab_results:write"]
        direction LR
        b1[Registra la muestra]
        b2[Inicia el procesamiento]
        b3[Registra valor, unidad<br/>y rango de referencia]
        b4{¿Resultado<br/>correcto?}
        b5[Valida el resultado<br/>con confirmación]
    end

    subgraph SI["⚙️ Plataforma · API"]
        direction LR
        i1[(Prueba «Solicitada»<br/>evento lab_order.created)]
        i2[(«Muestra tomada»)]
        i3[(«Resultado disponible»)]
        i4[(«Validado»<br/>AuditLog de lectura y validación)]
        i5{{403 si quien valida<br/>no tiene lab_results:write}}
    end

    a1 --> e1 --> i1 --> e2 --> b1 --> i2 --> b2 --> b3 --> i3 --> b4
    b4 -- "no: corrige" --> b3
    b4 -- "sí" --> b5 --> i4 --> e3 --> a2
    e3 -. "si recepción intenta validar" .-> i5
```

**Reglas que el diagrama respeta**
- **Todo es síncrono:** cada paso es un request y la pantalla muestra el nuevo estado al responder.
- **Avance lineal:** Solicitada → Esperando toma de muestra → Muestra tomada → En procesamiento → Resultado disponible → Validado → Entregado. No se puede saltar etapas.
- **Quién hace qué:** la muestra, el procesamiento y el registro del resultado los puede hacer cualquier rol con permiso sobre el pedido, también el administrador. La piscina de la bioquímica muestra el reparto habitual. Lo único exclusivo es validar.
- **Separación de funciones:**
  - Solo quien tiene `lab_results:write` (rol profesional, por ejemplo la bioquímica) valida.
  - El administrador del laboratorio no puede: la API responde `403` y la pantalla se lo explica.
  - Lo cubren las pruebas de API y el E2E `laboratorio.spec.ts`.
- **Lectura auditada:** cada lectura de un resultado clínico queda en `AuditLog`.

## 3. Expediente odontológico (Fase 17.1)

```mermaid
flowchart LR
    subgraph RC["🧑‍💼 Recepción"]
        direction LR
        r1[Registra o busca al cliente]
        r2[Agenda la cita]
        r3{{No ve la historia clínica<br/>403 y sin menú}}
    end

    subgraph OD["🦷 Odontóloga · dental_records:read/write"]
        direction LR
        o1[Busca por HC, cédula o nombre]
        o2{¿Tiene expediente?}
        o3[Abre el expediente<br/>perfil clínico inicial]
        o4[Revisa la ficha<br/>alergias destacadas]
        o5[Actualiza antecedentes<br/>y adjunta documentos]
    end

    subgraph PL["⚙️ Plataforma · API"]
        direction LR
        l1[(Asigna número de HC<br/>único en la empresa)]
        l2{{409: ya tiene expediente}}
        l3[(AuditLog: lectura del expediente,<br/>sin datos clínicos)]
        l4[(AuditLog: qué campos cambiaron,<br/>nunca su contenido)]
    end

    r1 --> r2 --> o1 --> o2
    o2 -- "no" --> o3 --> l1 --> o4
    o3 -. "duplicado" .-> l2
    o2 -- "sí" --> o4
    o4 --> l3
    o4 --> o5 --> l4
    r1 -. "intenta abrir la ficha" .-> r3
```

**Reglas que el diagrama respeta**
- **Todo es síncrono:** abrir, leer y actualizar el expediente, y su auditoría, ocurren dentro del request.
- **El expediente pertenece a la empresa, no a una sede.** Cuando se implementen varias sedes (Fase 16), un paciente conservará una sola historia.
- **Menores de edad:** la pantalla avisa que falta registrar al representante legal.
- **Recepción y administración** agendan y cobran, pero no leen la historia. Solo el rol profesional tiene `dental_records:*`.
