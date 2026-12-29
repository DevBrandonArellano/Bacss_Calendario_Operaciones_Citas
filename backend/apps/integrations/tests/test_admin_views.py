import pytest

from apps.integrations.models import ApiKey, CredentialStatus

pytestmark = pytest.mark.django_db


def test_create_api_key_returns_plaintext_secret_once(auth_client):
    response = auth_client.post(
        "/api/integrations/api-keys/", {"name": "Integración X", "scopes": ["customers:read"]}, format="json"
    )
    assert response.status_code == 201
    assert "secret" in response.data
    assert response.data["secret"].startswith(response.data["prefix"] + ".")


def test_list_api_keys_never_exposes_secret(auth_client, organization):
    ApiKey.generate(organization=organization, name="X", scopes=["customers:read"])
    response = auth_client.get("/api/integrations/api-keys/")
    assert response.status_code == 200
    assert all("secret" not in row and "secret_hash" not in row for row in response.data["results"])


def test_revoke_api_key(auth_client, organization):
    key, _plaintext = ApiKey.generate(organization=organization, name="X", scopes=["customers:read"])
    response = auth_client.delete(f"/api/integrations/api-keys/{key.id}/")
    assert response.status_code == 204
    key.refresh_from_db()
    assert key.status == CredentialStatus.REVOKED


def test_reception_role_cannot_manage_credentials(api_client, organization, system_roles, make_user):
    from rest_framework_simplejwt.tokens import RefreshToken

    reception = make_user(organization, "recepcion@test.com", roles=["reception"])
    token = RefreshToken.for_user(reception)
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {token.access_token}")
    response = api_client.post(
        "/api/integrations/api-keys/", {"name": "X", "scopes": ["customers:read"]}, format="json"
    )
    assert response.status_code == 403


def test_api_key_admin_only_lists_own_organization_keys(auth_client, organization, other_organization):
    ApiKey.generate(organization=other_organization, name="Ajena", scopes=["customers:read"])
    ApiKey.generate(organization=organization, name="Propia", scopes=["customers:read"])
    response = auth_client.get("/api/integrations/api-keys/")
    names = [row["name"] for row in response.data["results"]]
    assert names == ["Propia"]
