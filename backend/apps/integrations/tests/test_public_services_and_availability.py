import pytest

from apps.integrations.models import ApiKey
from apps.services.models import Service, ServiceStatus

pytestmark = pytest.mark.django_db


def _client_with_key(organization, scopes):
    from rest_framework.test import APIClient

    _key, plaintext = ApiKey.generate(organization=organization, name="Test", scopes=scopes)
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"ApiKey {plaintext}")
    return client


def test_list_services_only_returns_active(organization):
    Service.objects.create(
        organization=organization, name="Corte", duration_minutes=30, price=10, status=ServiceStatus.ACTIVE
    )
    Service.objects.create(
        organization=organization,
        name="Inactivo",
        duration_minutes=30,
        price=10,
        status=ServiceStatus.INACTIVE,
    )

    response = _client_with_key(organization, ["services:read"]).get("/api/public/v1/services/")
    names = [row["name"] for row in response.data["results"]]
    assert names == ["Corte"]


def test_availability_requires_scope(organization):
    response = _client_with_key(organization, ["services:read"]).get(
        "/api/public/v1/availability/?service_id=00000000-0000-0000-0000-000000000000"
        "&branch_id=00000000-0000-0000-0000-000000000000&date=2026-09-01"
    )
    assert response.status_code == 403


def test_availability_returns_not_found_for_missing_service(organization):
    response = _client_with_key(organization, ["availability:read"]).get(
        "/api/public/v1/availability/?service_id=00000000-0000-0000-0000-000000000000"
        "&branch_id=00000000-0000-0000-0000-000000000000&date=2026-09-01"
    )
    assert response.status_code == 404
