import pytest
from django.urls import reverse
from rest_framework import status

from apps.customers.models import Customer

pytestmark = pytest.mark.django_db


def test_create_customer_assigns_organization_from_authenticated_user(auth_client, organization):
    response = auth_client.post(
        reverse("customer-list"), {"first_name": "Ana", "last_name": "Pérez"}, format="json"
    )

    assert response.status_code == status.HTTP_201_CREATED
    customer = Customer.all_objects.get(id=response.data["id"])
    assert customer.organization_id == organization.id


def test_create_customer_ignores_organization_sent_in_body(auth_client, organization, other_organization):
    response = auth_client.post(
        reverse("customer-list"),
        {"first_name": "Ana", "last_name": "Pérez", "organization": str(other_organization.id)},
        format="json",
    )

    customer = Customer.all_objects.get(id=response.data["id"])
    assert customer.organization_id == organization.id


def test_list_customers_never_returns_other_organization_data(auth_client, organization, other_organization):
    Customer.all_objects.create(organization=organization, first_name="Propio", last_name="Cliente")
    Customer.all_objects.create(organization=other_organization, first_name="Ajeno", last_name="Cliente")

    response = auth_client.get(reverse("customer-list"))

    names = [c["first_name"] for c in response.data["results"]]
    assert names == ["Propio"]


def test_update_customer(auth_client, organization):
    customer = Customer.all_objects.create(organization=organization, first_name="Ana", last_name="Pérez")

    response = auth_client.patch(
        reverse("customer-detail", args=[customer.id]), {"phone": "0999999999"}, format="json"
    )

    assert response.status_code == status.HTTP_200_OK
    customer.refresh_from_db()
    assert customer.phone == "0999999999"


def test_delete_customer(auth_client, organization):
    customer = Customer.all_objects.create(organization=organization, first_name="Ana", last_name="Pérez")

    response = auth_client.delete(reverse("customer-detail", args=[customer.id]))

    assert response.status_code == status.HTTP_204_NO_CONTENT
    assert not Customer.all_objects.filter(id=customer.id).exists()


def test_cannot_delete_customer_of_other_organization(auth_client, other_organization):
    foreign = Customer.all_objects.create(
        organization=other_organization, first_name="Ajeno", last_name="Cliente"
    )

    response = auth_client.delete(reverse("customer-detail", args=[foreign.id]))

    assert response.status_code == status.HTTP_404_NOT_FOUND
    assert Customer.all_objects.filter(id=foreign.id).exists()


@pytest.mark.parametrize(
    "query,expected_names",
    [
        ("Ana", ["Ana"]),
        ("perez", ["Ana", "Bruno"]),  # coincide por apellido en ambos (case-insensitive)
        ("0999", ["Ana"]),  # coincide por teléfono
        ("zzz-no-existe", []),
        # Regresión (E2E Odontología, 2026-12-21): nombre y apellido juntos no encontraban a nadie.
        ("Ana Perez", ["Ana"]),
        ("perez  ana", ["Ana"]),  # cada palabra debe coincidir en algún campo, en cualquier orden
        ("Ana Gomez", []),  # todas las palabras deben coincidir, no basta con una
    ],
)
def test_search_matches_name_document_phone_and_email(auth_client, organization, query, expected_names):
    Customer.all_objects.create(
        organization=organization, first_name="Ana", last_name="Perez", phone="0999999999"
    )
    Customer.all_objects.create(
        organization=organization, first_name="Bruno", last_name="Perez", phone="0888888888"
    )

    response = auth_client.get(reverse("customer-search"), {"q": query})

    names = sorted(c["first_name"] for c in response.data["results"])
    assert names == sorted(expected_names)


def test_search_never_returns_other_organization_data(auth_client, organization, other_organization):
    Customer.all_objects.create(organization=organization, first_name="Ana", last_name="Perez")
    Customer.all_objects.create(organization=other_organization, first_name="Ana", last_name="Ajena")

    response = auth_client.get(reverse("customer-search"), {"q": "Ana"})

    last_names = [c["last_name"] for c in response.data["results"]]
    assert last_names == ["Perez"]


def test_history_endpoint_returns_customer_summary(auth_client, organization):
    customer = Customer.all_objects.create(organization=organization, first_name="Ana", last_name="Perez")

    response = auth_client.get(reverse("customer-history", args=[customer.id]))

    assert response.status_code == status.HTTP_200_OK
    assert response.data["full_name"] == "Ana Perez"
    assert response.data["appointments"] == []


def test_history_of_foreign_customer_returns_404(auth_client, other_organization):
    foreign = Customer.all_objects.create(
        organization=other_organization, first_name="Ana", last_name="Ajena"
    )

    response = auth_client.get(reverse("customer-history", args=[foreign.id]))

    assert response.status_code == status.HTTP_404_NOT_FOUND


def test_reception_can_create_customer(api_client, organization, make_user, system_roles):
    from rest_framework_simplejwt.tokens import RefreshToken

    reception_user = make_user(organization, "recepcion@test.com", roles=["reception"])
    token = RefreshToken.for_user(reception_user)
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {token.access_token}")

    response = api_client.post(
        reverse("customer-list"), {"first_name": "Ana", "last_name": "Pérez"}, format="json"
    )

    assert response.status_code == status.HTTP_201_CREATED


def test_professional_cannot_create_customer(api_client, organization, make_user, system_roles):
    from rest_framework_simplejwt.tokens import RefreshToken

    professional_user = make_user(organization, "profesional@test.com", roles=["professional"])
    token = RefreshToken.for_user(professional_user)
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {token.access_token}")

    response = api_client.post(
        reverse("customer-list"), {"first_name": "Ana", "last_name": "Pérez"}, format="json"
    )

    assert response.status_code == status.HTTP_403_FORBIDDEN


def _appointment(organization, customer, day, **overrides):
    from datetime import time

    from apps.appointments.models import Appointment, AppointmentStatus
    from apps.branches.models import Branch
    from apps.services.models import Employee, Service

    branch = Branch.all_objects.create(organization=organization, name=f"Sucursal {day}")
    service, _ = Service.all_objects.get_or_create(
        organization=organization, name="Corte", defaults={"duration_minutes": 30, "price": "10"}
    )
    employee = Employee.all_objects.create(
        organization=organization, branch=branch, first_name="Ana", last_name="Prof"
    )
    fields = {
        "organization": organization,
        "branch": branch,
        "customer": customer,
        "service": service,
        "employee": employee,
        "appointment_date": day,
        "start_time": time(10, 0),
        "end_time": time(10, 30),
        "duration_minutes": 30,
        "price": "10.00",
        "status": AppointmentStatus.COMPLETED,
    }
    fields.update(overrides)
    return Appointment.all_objects.create(**fields)


def test_history_lists_customer_appointments_newest_first_with_names(auth_client, organization):
    """Regresión: el historial devolvía siempre `appointments: []` (placeholder de la Fase 3)."""
    from datetime import date

    customer = Customer.all_objects.create(organization=organization, first_name="Ana", last_name="Perez")
    other = Customer.all_objects.create(organization=organization, first_name="Luis", last_name="Otro")
    older = _appointment(organization, customer, date(2026, 11, 2))
    newer = _appointment(organization, customer, date(2026, 12, 1))
    _appointment(organization, other, date(2026, 12, 5))

    response = auth_client.get(reverse("customer-history", args=[customer.id]))

    assert response.status_code == status.HTTP_200_OK
    assert [a["id"] for a in response.data["appointments"]] == [str(newer.id), str(older.id)]
    first = response.data["appointments"][0]
    assert first["service_name"] == "Corte"
    assert first["employee_name"] == "Ana Prof"


def test_history_appointments_are_capped(auth_client, organization):
    from datetime import date, timedelta

    from apps.customers.serializers import HISTORY_APPOINTMENTS_LIMIT

    customer = Customer.all_objects.create(organization=organization, first_name="Ana", last_name="Perez")
    for offset in range(HISTORY_APPOINTMENTS_LIMIT + 2):
        _appointment(organization, customer, date(2026, 1, 1) + timedelta(days=offset))

    response = auth_client.get(reverse("customer-history", args=[customer.id]))

    assert len(response.data["appointments"]) == HISTORY_APPOINTMENTS_LIMIT
