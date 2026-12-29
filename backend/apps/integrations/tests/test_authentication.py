import pytest
from rest_framework import exceptions
from rest_framework.request import Request
from rest_framework.test import APIRequestFactory

from apps.integrations.authentication import (
    ApiKeyAuthentication,
    PublicJWTAuthentication,
    issue_oauth_access_token,
)
from apps.integrations.models import ApiKey, CredentialStatus, OAuthClient

pytestmark = pytest.mark.django_db

factory = APIRequestFactory()


def _drf_request(headers: dict) -> Request:
    django_request = factory.get("/api/public/v1/customers/", **headers)
    return Request(django_request)


def test_api_key_authentication_succeeds_with_valid_key(organization):
    key, plaintext = ApiKey.generate(organization=organization, name="X", scopes=["customers:read"])
    request = _drf_request({"HTTP_AUTHORIZATION": f"ApiKey {plaintext}"})
    principal, credential = ApiKeyAuthentication().authenticate(request)
    assert credential == key
    assert principal.organization_id == organization.id
    assert principal.scopes == {"customers:read"}


def test_api_key_authentication_rejects_wrong_secret(organization):
    key, _plaintext = ApiKey.generate(organization=organization, name="X", scopes=["customers:read"])
    request = _drf_request({"HTTP_AUTHORIZATION": f"ApiKey {key.prefix}.secreto-falso"})
    with pytest.raises(exceptions.AuthenticationFailed):
        ApiKeyAuthentication().authenticate(request)


def test_api_key_authentication_rejects_revoked_key(organization):
    key, plaintext = ApiKey.generate(organization=organization, name="X", scopes=["customers:read"])
    key.status = CredentialStatus.REVOKED
    key.save(update_fields=["status"])
    request = _drf_request({"HTTP_AUTHORIZATION": f"ApiKey {plaintext}"})
    with pytest.raises(exceptions.AuthenticationFailed):
        ApiKeyAuthentication().authenticate(request)


def test_oauth_bearer_authentication_succeeds(organization):
    client, _secret = OAuthClient.generate(
        organization=organization, name="ERP", scopes=["appointments:read"]
    )
    token, _expires_in = issue_oauth_access_token(client)
    request = _drf_request({"HTTP_AUTHORIZATION": f"Bearer {token}"})
    principal, credential = PublicJWTAuthentication().authenticate(request)
    assert credential == client
    assert principal.scopes == {"appointments:read"}


def test_api_key_and_oauth_authentication_share_single_resolution(organization, django_assert_num_queries):
    key, plaintext = ApiKey.generate(organization=organization, name="X", scopes=["customers:read"])
    request = _drf_request({"HTTP_AUTHORIZATION": f"ApiKey {plaintext}"})
    ApiKeyAuthentication().authenticate(request)
    # Segunda llamada (simula lo que hace PublicJWTAuthentication en la
    # misma request): no debe volver a tocar la base de datos ni re-hashear.
    with django_assert_num_queries(0):
        result = PublicJWTAuthentication().authenticate(request)
    assert result is None
