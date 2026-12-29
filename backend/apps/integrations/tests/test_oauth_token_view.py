import pytest
from rest_framework.test import APIClient

from apps.integrations.models import CredentialStatus, OAuthClient

pytestmark = pytest.mark.django_db


def test_token_endpoint_issues_access_token_for_valid_credentials(organization):
    client, secret = OAuthClient.generate(organization=organization, name="ERP", scopes=["appointments:read"])
    response = APIClient().post(
        "/api/public/v1/oauth/token/",
        {"grant_type": "client_credentials", "client_id": client.client_id, "client_secret": secret},
    )
    assert response.status_code == 200
    assert response.data["token_type"] == "Bearer"
    assert response.data["scope"] == "appointments:read"


def test_token_endpoint_rejects_wrong_secret(organization):
    client, _secret = OAuthClient.generate(
        organization=organization, name="ERP", scopes=["appointments:read"]
    )
    response = APIClient().post(
        "/api/public/v1/oauth/token/",
        {"grant_type": "client_credentials", "client_id": client.client_id, "client_secret": "malo"},
    )
    assert response.status_code == 403
    assert response.data["code"] == "permission_denied"


def test_token_endpoint_rejects_revoked_client(organization):
    client, secret = OAuthClient.generate(organization=organization, name="ERP", scopes=["appointments:read"])
    client.status = CredentialStatus.REVOKED
    client.save(update_fields=["status"])
    response = APIClient().post(
        "/api/public/v1/oauth/token/",
        {"grant_type": "client_credentials", "client_id": client.client_id, "client_secret": secret},
    )
    assert response.status_code == 403
