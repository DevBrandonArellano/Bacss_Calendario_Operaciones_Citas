import pytest

from apps.integrations.models import ApiKey, CredentialStatus, OAuthClient
from core import exceptions as domain_exceptions

pytestmark = pytest.mark.django_db


def test_api_key_generate_returns_plaintext_secret_once(organization):
    key, plaintext = ApiKey.generate(
        organization=organization, name="Integración X", scopes=["customers:read"]
    )
    assert plaintext.startswith(f"{key.prefix}.")
    assert key.secret_hash != plaintext
    assert key.status == CredentialStatus.ACTIVE


def test_api_key_verify_secret_roundtrip(organization):
    key, plaintext = ApiKey.generate(
        organization=organization, name="Integración X", scopes=["customers:read"]
    )
    secret = plaintext.split(".", 1)[1]
    assert key.verify_secret(secret) is True
    assert key.verify_secret("secreto-incorrecto") is False


def test_api_key_generate_rejects_unknown_scope(organization):
    with pytest.raises(domain_exceptions.ValidationError):
        ApiKey.generate(organization=organization, name="X", scopes=["no_existe:read"])


def test_oauth_client_generate_and_verify(organization):
    client, secret = OAuthClient.generate(
        organization=organization, name="ERP tercero", scopes=["appointments:read"]
    )
    assert client.verify_secret(secret) is True
    assert client.verify_secret("otro") is False
