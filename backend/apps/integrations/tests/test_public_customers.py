import pytest

from apps.customers.models import Customer
from apps.integrations.models import ApiKey

pytestmark = pytest.mark.django_db


def _client_with_key(organization, scopes):
    from rest_framework.test import APIClient

    _key, plaintext = ApiKey.generate(organization=organization, name="Test", scopes=scopes)
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"ApiKey {plaintext}")
    return client


def test_list_customers_only_returns_own_organization(organization, other_organization):
    Customer.objects.create(organization=organization, first_name="Ana", last_name="Pérez")
    Customer.objects.create(organization=other_organization, first_name="Luis", last_name="Gómez")

    response = _client_with_key(organization, ["customers:read"]).get("/api/public/v1/customers/")
    assert response.status_code == 200
    names = [row["first_name"] for row in response.data["results"]]
    assert names == ["Ana"]
    assert response["X-Total-Count"] == "1"


def test_create_customer_requires_write_scope(organization):
    response = _client_with_key(organization, ["customers:read"]).post(
        "/api/public/v1/customers/", {"first_name": "Nuevo", "last_name": "Cliente"}, format="json"
    )
    assert response.status_code == 403


def test_create_customer_with_write_scope_assigns_credential_organization(organization):
    response = _client_with_key(organization, ["customers:write"]).post(
        "/api/public/v1/customers/", {"first_name": "Nuevo", "last_name": "Cliente"}, format="json"
    )
    assert response.status_code == 201
    customer = Customer.objects.get(id=response.data["id"])
    assert customer.organization_id == organization.id


def test_request_without_credentials_is_rejected(organization):
    from rest_framework.test import APIClient

    response = APIClient().get("/api/public/v1/customers/")
    assert response.status_code in (401, 403)


def test_response_includes_rate_limit_headers(organization):
    response = _client_with_key(organization, ["customers:read"]).get("/api/public/v1/customers/")
    assert "X-RateLimit-Limit" in response
    assert "X-RateLimit-Remaining" in response
