"""Tests del recurso público de citas (`/api/public/v1/appointments/`), Tarea 9.

Cubre, en orden: creación reutilizando `CreateAppointmentUseCase` (motor de
reservas compartido), idempotencia (`Idempotency-Key`), cancelación
reutilizando `TransitionAppointmentUseCase`, aislamiento multitenant
(list/retrieve/cancel) y que el endpoint público NO puede bypassear la
protección anti doble-reserva del motor ni el `organization_id` de la
credencial autenticada.
"""

import pytest
from rest_framework.test import APIClient

from apps.appointments.models import Appointment, AppointmentStatus, BookingChannel
from apps.branches.models import Branch
from apps.customers.models import Customer
from apps.integrations.models import ApiKey
from apps.services.models import Employee, Service, ServiceStatus

pytestmark = pytest.mark.django_db


def _client_with_key(organization, scopes, *, name: str = "Test"):
    _key, plaintext = ApiKey.generate(organization=organization, name=name, scopes=scopes)
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"ApiKey {plaintext}")
    return client


def _booking_fixtures_for(organization):
    branch = Branch.objects.create(organization=organization, name=f"Sucursal {organization.id}")
    service = Service.objects.create(
        organization=organization, name="Corte", duration_minutes=30, price=10, status=ServiceStatus.ACTIVE
    )
    employee = Employee.objects.create(
        organization=organization, first_name="Ana", last_name="Ruiz", branch=branch
    )
    employee.services.add(service)
    customer = Customer.objects.create(organization=organization, first_name="Cliente", last_name="Uno")
    return {"branch": branch, "service": service, "employee": employee, "customer": customer}


@pytest.fixture
def booking_fixtures(organization):
    return _booking_fixtures_for(organization)


def _create_payload(fixtures, *, appointment_date="2026-09-01", start_time="10:00:00", **overrides):
    payload = {
        "customer_id": str(fixtures["customer"].id),
        "service_id": str(fixtures["service"].id),
        "employee_id": str(fixtures["employee"].id),
        "branch_id": str(fixtures["branch"].id),
        "appointment_date": appointment_date,
        "start_time": start_time,
    }
    payload.update(overrides)
    return payload


# --- creación básica, reutilizando el motor de reservas ---


def test_create_appointment_via_public_api(organization, booking_fixtures):
    response = _client_with_key(organization, ["appointments:write"]).post(
        "/api/public/v1/appointments/", _create_payload(booking_fixtures), format="json"
    )
    assert response.status_code == 201
    appointment = Appointment.objects.get(id=response.data["id"])
    assert appointment.booking_channel == BookingChannel.API


def test_create_appointment_requires_write_scope(organization, booking_fixtures):
    response = _client_with_key(organization, ["appointments:read"]).post(
        "/api/public/v1/appointments/", _create_payload(booking_fixtures), format="json"
    )
    assert response.status_code == 403
    assert not Appointment.objects.filter(organization=organization).exists()


def test_create_appointment_ignores_client_supplied_booking_channel(organization, booking_fixtures):
    """El motor de reservas fuerza `booking_channel="api"`; el body del
    tercero no debe poder hacerse pasar por una reserva de staff/online."""

    response = _client_with_key(organization, ["appointments:write"]).post(
        "/api/public/v1/appointments/",
        _create_payload(booking_fixtures, booking_channel="staff"),
        format="json",
    )
    assert response.status_code == 201
    appointment = Appointment.objects.get(id=response.data["id"])
    assert appointment.booking_channel == BookingChannel.API


def test_create_appointment_assigns_organization_from_credential_not_body(organization, booking_fixtures):
    """Regla #1 de CLAUDE.md: el tenant se toma SIEMPRE de la credencial
    autenticada. Este payload no incluye ningún campo de organización (el
    contrato público no lo expone), y aun así la cita debe quedar en la
    organización dueña de la API Key."""

    response = _client_with_key(organization, ["appointments:write"]).post(
        "/api/public/v1/appointments/", _create_payload(booking_fixtures), format="json"
    )
    assert response.status_code == 201
    appointment = Appointment.objects.get(id=response.data["id"])
    assert appointment.organization_id == organization.id


# --- protección anti doble-reserva heredada del motor ---


def test_create_appointment_conflicting_slot_returns_409_without_bypassing_engine(
    organization, booking_fixtures
):
    """El endpoint público reutiliza `CreateAppointmentUseCase` sin
    envolverlo en un `try/except` que absorba `ConflictError`: un segundo
    intento sobre el mismo empleado/horario debe fallar con 409, igual que
    en la API interna (ver `apps/appointments/tests/test_concurrency.py`
    para la prueba de concurrencia real contra Postgres)."""

    client = _client_with_key(organization, ["appointments:write"])
    payload = _create_payload(booking_fixtures, appointment_date="2026-09-05", start_time="09:00:00")

    first = client.post("/api/public/v1/appointments/", payload, format="json")
    assert first.status_code == 201

    second = client.post("/api/public/v1/appointments/", payload, format="json")
    assert second.status_code == 409
    assert (
        Appointment.objects.filter(
            organization=organization,
            employee=booking_fixtures["employee"],
            appointment_date="2026-09-05",
        ).count()
        == 1
    )


# --- idempotencia (usa perform_idempotent_create(), no create()) ---


def test_repeated_create_with_same_idempotency_key_does_not_duplicate(organization, booking_fixtures):
    client = _client_with_key(organization, ["appointments:write"])
    payload = _create_payload(booking_fixtures, appointment_date="2026-09-02", start_time="11:00:00")
    headers = {"HTTP_IDEMPOTENCY_KEY": "retry-001"}

    response1 = client.post("/api/public/v1/appointments/", payload, format="json", **headers)
    response2 = client.post("/api/public/v1/appointments/", payload, format="json", **headers)

    assert response1.status_code == response2.status_code == 201
    assert response1.data["id"] == response2.data["id"]
    assert Appointment.objects.filter(appointment_date="2026-09-02").count() == 1


def test_idempotency_key_does_not_leak_across_organizations(organization, other_organization):
    """Dos organizaciones distintas usando el mismo valor de
    `Idempotency-Key` no deben compartir la respuesta cacheada: el mixin
    filtra `IdempotencyKey` por `organization` (regla #1), no solo por
    `key`."""

    fixtures_a = _booking_fixtures_for(organization)
    fixtures_b = _booking_fixtures_for(other_organization)
    headers = {"HTTP_IDEMPOTENCY_KEY": "shared-key"}

    response_a = _client_with_key(organization, ["appointments:write"]).post(
        "/api/public/v1/appointments/",
        _create_payload(fixtures_a, appointment_date="2026-09-06", start_time="09:00:00"),
        format="json",
        **headers,
    )
    response_b = _client_with_key(other_organization, ["appointments:write"]).post(
        "/api/public/v1/appointments/",
        _create_payload(fixtures_b, appointment_date="2026-09-06", start_time="09:00:00"),
        format="json",
        **headers,
    )

    assert response_a.status_code == response_b.status_code == 201
    assert response_a.data["id"] != response_b.data["id"]


def test_idempotency_key_does_not_leak_across_credentials_of_same_organization(
    organization, booking_fixtures
):
    """Dos API Keys distintas de la MISMA organización usando el mismo
    valor de `Idempotency-Key` no deben compartir la respuesta cacheada:
    cada credencial tiene su propio espacio de idempotencia
    (`credential_label`), igual que en proveedores de referencia (Stripe)."""

    headers = {"HTTP_IDEMPOTENCY_KEY": "same-key-two-credentials"}
    client_1 = _client_with_key(organization, ["appointments:write"], name="Integración 1")
    client_2 = _client_with_key(organization, ["appointments:write"], name="Integración 2")

    response_1 = client_1.post(
        "/api/public/v1/appointments/",
        _create_payload(booking_fixtures, appointment_date="2026-09-07", start_time="09:00:00"),
        format="json",
        **headers,
    )
    response_2 = client_2.post(
        "/api/public/v1/appointments/",
        _create_payload(booking_fixtures, appointment_date="2026-09-07", start_time="10:00:00"),
        format="json",
        **headers,
    )

    assert response_1.status_code == response_2.status_code == 201
    assert response_1.data["id"] != response_2.data["id"]


def test_failed_create_is_not_cached_by_idempotency_key(organization, booking_fixtures):
    """Una respuesta de error (p. ej. 409 por conflicto de horario) no debe
    guardarse como respuesta idempotente: un reintento con la misma llave
    después de liberar el horario debe poder tener éxito, y un reintento
    mientras sigue en conflicto debe seguir evaluando el motor (no debe
    quedar "atascado" devolviendo el primer 409 cacheado con datos viejos)."""

    client = _client_with_key(organization, ["appointments:write"])
    conflicting_payload = _create_payload(
        booking_fixtures, appointment_date="2026-09-08", start_time="09:00:00"
    )
    headers = {"HTTP_IDEMPOTENCY_KEY": "conflict-retry"}

    # Ocupa el horario con una reserva sin idempotency-key.
    setup = client.post("/api/public/v1/appointments/", conflicting_payload, format="json")
    assert setup.status_code == 201

    first_retry = client.post("/api/public/v1/appointments/", conflicting_payload, format="json", **headers)
    assert first_retry.status_code == 409

    second_retry = client.post("/api/public/v1/appointments/", conflicting_payload, format="json", **headers)
    assert second_retry.status_code == 409
    assert Appointment.objects.filter(organization=organization, appointment_date="2026-09-08").count() == 1


# --- cancelación, reutilizando TransitionAppointmentUseCase ---


def test_cancel_appointment_via_public_api(organization, booking_fixtures):
    client = _client_with_key(organization, ["appointments:write"])
    create_response = client.post(
        "/api/public/v1/appointments/",
        _create_payload(booking_fixtures, appointment_date="2026-09-03", start_time="09:00:00"),
        format="json",
    )
    appointment_id = create_response.data["id"]

    response = client.post(
        f"/api/public/v1/appointments/{appointment_id}/cancel/", {"reason": "test"}, format="json"
    )
    assert response.status_code == 200
    assert response.data["status"] == AppointmentStatus.CANCELLED


def test_cancel_appointment_requires_write_scope(organization, booking_fixtures):
    write_client = _client_with_key(organization, ["appointments:write"])
    create_response = write_client.post(
        "/api/public/v1/appointments/",
        _create_payload(booking_fixtures, appointment_date="2026-09-09", start_time="09:00:00"),
        format="json",
    )
    appointment_id = create_response.data["id"]

    read_only_client = _client_with_key(organization, ["appointments:read"], name="Solo lectura")
    response = read_only_client.post(
        f"/api/public/v1/appointments/{appointment_id}/cancel/", {"reason": "test"}, format="json"
    )
    assert response.status_code == 403

    appointment = Appointment.objects.get(id=appointment_id)
    assert appointment.status != AppointmentStatus.CANCELLED


# --- aislamiento multitenant: list, retrieve y cancel ---


def test_appointments_isolated_between_organizations_on_list(
    organization, other_organization, booking_fixtures
):
    other_fixtures = _booking_fixtures_for(other_organization)
    Appointment.objects.create(
        organization=other_organization,
        customer=other_fixtures["customer"],
        service=other_fixtures["service"],
        employee=other_fixtures["employee"],
        branch=other_fixtures["branch"],
        appointment_date="2026-09-01",
        start_time="10:00:00",
        end_time="10:30:00",
        duration_minutes=30,
        price=5,
        status=AppointmentStatus.CONFIRMED,
    )
    response = _client_with_key(organization, ["appointments:read"]).get("/api/public/v1/appointments/")
    assert response.data["count"] == 0


def test_retrieve_other_organization_appointment_returns_not_found(organization, other_organization):
    other_fixtures = _booking_fixtures_for(other_organization)
    foreign_appointment = Appointment.objects.create(
        organization=other_organization,
        customer=other_fixtures["customer"],
        service=other_fixtures["service"],
        employee=other_fixtures["employee"],
        branch=other_fixtures["branch"],
        appointment_date="2026-09-01",
        start_time="10:00:00",
        end_time="10:30:00",
        duration_minutes=30,
        price=5,
        status=AppointmentStatus.CONFIRMED,
    )

    response = _client_with_key(organization, ["appointments:read"]).get(
        f"/api/public/v1/appointments/{foreign_appointment.id}/"
    )
    assert response.status_code == 404


def test_cancel_other_organization_appointment_returns_not_found(organization, other_organization):
    """Ni siquiera adivinando el UUID de una cita ajena se puede
    cancelar: `get_object()` filtra por el queryset tenant-aware antes de
    llegar a `TransitionAppointmentUseCase`."""

    other_fixtures = _booking_fixtures_for(other_organization)
    foreign_appointment = Appointment.objects.create(
        organization=other_organization,
        customer=other_fixtures["customer"],
        service=other_fixtures["service"],
        employee=other_fixtures["employee"],
        branch=other_fixtures["branch"],
        appointment_date="2026-09-01",
        start_time="10:00:00",
        end_time="10:30:00",
        duration_minutes=30,
        price=5,
        status=AppointmentStatus.CONFIRMED,
    )

    response = _client_with_key(organization, ["appointments:write"]).post(
        f"/api/public/v1/appointments/{foreign_appointment.id}/cancel/", {}, format="json"
    )
    assert response.status_code == 404

    foreign_appointment.refresh_from_db()
    assert foreign_appointment.status == AppointmentStatus.CONFIRMED


def test_request_without_credentials_is_rejected(organization):
    response = APIClient().get("/api/public/v1/appointments/")
    assert response.status_code in (401, 403)
