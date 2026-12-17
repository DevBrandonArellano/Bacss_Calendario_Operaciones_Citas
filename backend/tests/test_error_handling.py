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
        assert body["code"] == "conflict"
        assert "desactiv" in body["message"]
    assert Employee.all_objects.filter(id=employee.id).exists()
