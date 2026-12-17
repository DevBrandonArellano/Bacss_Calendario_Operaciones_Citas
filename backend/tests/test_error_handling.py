import pytest
from django.urls import reverse
from rest_framework import status

pytestmark = pytest.mark.django_db


def test_error_response_has_uniform_shape(api_client):
    response = api_client.post(
        reverse("auth-login"), {"email": "no@existe.com", "password": "x"}, format="json"
    )

    assert response.status_code == status.HTTP_401_UNAUTHORIZED
    body = response.json()
    assert set(["code", "message", "details", "request_id"]).issubset(body.keys())
    assert body["request_id"]


def test_response_includes_correlation_id_header(api_client):
    response = api_client.get(reverse("branch-list"))

    assert "X-Request-Id" in response.headers


def test_incoming_correlation_id_is_propagated(api_client):
    response = api_client.get(reverse("branch-list"), HTTP_X_REQUEST_ID="test-correlation-123")

    assert response.headers["X-Request-Id"] == "test-correlation-123"


def test_not_found_of_foreign_tenant_resource_does_not_leak_403(auth_client, other_organization):
    from apps.branches.models import Branch

    foreign = Branch.all_objects.create(organization=other_organization, name="Ajena")

    response = auth_client.get(reverse("branch-detail", args=[foreign.id]))

    body = response.json()
    assert response.status_code == status.HTTP_404_NOT_FOUND
    assert body["code"] == "not_found"


def _employee_with_appointment(organization):
    from datetime import date, time

    from apps.appointments.models import Appointment, AppointmentStatus
    from apps.branches.models import Branch
    from apps.customers.models import Customer
    from apps.services.models import Employee, Service

    branch = Branch.all_objects.create(organization=organization, name="Norte")
    customer = Customer.all_objects.create(organization=organization, first_name="María", last_name="P")
    service = Service.all_objects.create(
        organization=organization, name="Corte", duration_minutes=30, price="10"
    )
    employee = Employee.all_objects.create(
        organization=organization, branch=branch, first_name="Ana", last_name="P"
    )
    Appointment.all_objects.create(
        organization=organization,
        branch=branch,
        customer=customer,
        service=service,
        employee=employee,
        appointment_date=date(2026, 12, 21),
        start_time=time(10, 0),
        end_time=time(10, 30),
        duration_minutes=30,
        price="10.00",
        status=AppointmentStatus.CONFIRMED,
    )
    return employee, service, customer


def test_deleting_record_referenced_by_appointments_returns_409_not_500(auth_client, organization):
    """Regresión: ProtectedError (FK on_delete=PROTECT) se devolvía como 500 «error inesperado»."""
    from apps.services.models import Employee

    employee, service, customer = _employee_with_appointment(organization)

    responses = [
        auth_client.delete(reverse("employee-detail", args=[employee.id])),
        auth_client.delete(reverse("service-detail", args=[service.id])),
        auth_client.delete(reverse("customer-detail", args=[customer.id])),
    ]

    for response in responses:
        body = response.json()
        assert response.status_code == status.HTTP_409_CONFLICT
        assert body["code"] == "record_in_use"
        assert "desactiv" in body["message"]
    assert Employee.all_objects.filter(id=employee.id).exists()


# --- Códigos específicos y casos que antes no tenían formato uniforme (docs/error-handling.md) ---


def test_cada_codigo_del_catalogo_tiene_descripcion_y_estado_http():
    from core.error_codes import ERROR_CATALOG, ErrorCode

    assert set(ERROR_CATALOG) == set(ErrorCode)
    for code, entry in ERROR_CATALOG.items():
        assert entry.description, code
        assert 400 <= entry.http_status <= 599, code


def test_las_excepciones_de_dominio_usan_codigos_del_catalogo():
    from core import exceptions as domain_exceptions
    from core.error_codes import ErrorCode

    for exc_class in (
        domain_exceptions.DomainError,
        domain_exceptions.ValidationError,
        domain_exceptions.PermissionDeniedError,
        domain_exceptions.NotFoundError,
        domain_exceptions.ConflictError,
        domain_exceptions.RateLimitExceededError,
    ):
        assert exc_class.code in set(ErrorCode)
    assert domain_exceptions.ConflictError("x", code=ErrorCode.SLOT_UNAVAILABLE).code == "slot_unavailable"


def test_registro_duplicado_en_base_de_datos_devuelve_409_y_no_500(auth_client, organization):
    """Regresión: un SKU repetido violaba un constraint único y salía como 500 «error inesperado»."""
    from apps.organizations.models import ModuleActivation, ModuleCode

    ModuleActivation.objects.create(organization=organization, module_code=ModuleCode.STORE)
    payload = {"sku": "CAM-001", "name": "Camiseta", "price": "20.00"}
    assert auth_client.post(reverse("product-list"), payload, format="json").status_code == 201

    response = auth_client.post(reverse("product-list"), payload, format="json")

    body = response.json()
    assert response.status_code == status.HTTP_409_CONFLICT
    assert body["code"] == "duplicate_record"
    assert "Ya existe" in body["message"]
    assert "unique" not in str(body).lower()  # no filtra nombres de constraints ni tablas


def test_ruta_api_inexistente_devuelve_json_uniforme(api_client):
    response = api_client.get("/api/no-existe/")

    assert response.status_code == status.HTTP_404_NOT_FOUND
    assert response["Content-Type"].startswith("application/json")
    body = response.json()
    assert body["code"] == "endpoint_not_found"
    assert body["request_id"]


def test_token_invalido_da_mensaje_claro_sin_detalles_internos(api_client):
    response = api_client.get(reverse("branch-list"), HTTP_AUTHORIZATION="Bearer abc")

    body = response.json()
    assert response.status_code == status.HTTP_401_UNAUTHORIZED
    assert body["code"] == "token_invalid"
    assert "sesión" in body["message"]
    assert body["details"] == {}


def test_sin_credenciales_pide_iniciar_sesion(api_client):
    body = api_client.get(reverse("branch-list")).json()

    assert body["code"] == "not_authenticated"
    assert "Inicia sesión" in body["message"]


def test_error_de_validacion_usa_el_mensaje_del_campo(api_client):
    response = api_client.post(reverse("auth-login"), {"email": "a@b.com"}, format="json")

    body = response.json()
    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert body["code"] == "validation_error"
    assert body["message"] == "password: Este campo es requerido."
    assert body["details"] == {"password": ["Este campo es requerido."]}


def test_json_mal_formado_devuelve_malformed_request(api_client):
    response = api_client.post(reverse("auth-login"), "{no es json", content_type="application/json")

    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert response.json()["code"] == "malformed_request"


def test_transicion_invalida_explica_los_estados_en_espanol(auth_client, organization):
    from apps.appointments.models import Appointment, AppointmentStatus

    employee, _service, _customer = _employee_with_appointment(organization)
    appointment = Appointment.all_objects.get(employee=employee)
    appointment.status = AppointmentStatus.COMPLETED
    appointment.save(update_fields=["status"])

    response = auth_client.post(reverse("appointment-confirm", args=[appointment.id]))

    body = response.json()
    assert response.status_code == status.HTTP_409_CONFLICT
    assert body["code"] == "invalid_status_transition"
    assert body["message"] == "No se puede pasar de «Completada» a «Confirmada»."
    assert body["details"] == {"from": "completed", "to": "confirmed"}
