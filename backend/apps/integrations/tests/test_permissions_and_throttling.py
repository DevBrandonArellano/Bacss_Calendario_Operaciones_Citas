import pytest
from rest_framework.request import Request
from rest_framework.test import APIRequestFactory

from apps.integrations.authentication import PublicApiPrincipal
from apps.integrations.permissions import HasScope

pytestmark = pytest.mark.django_db

factory = APIRequestFactory()


class _Anon:
    is_authenticated = False


def test_has_scope_denies_unauthenticated_principal():
    request = Request(factory.get("/"))
    request._user = _Anon()
    assert HasScope("customers:read").has_permission(request, view=None) is False


def test_has_scope_allows_when_scope_present(organization):
    principal = PublicApiPrincipal(
        organization=organization, scopes=frozenset({"customers:read"}), credential_label="apikey:x"
    )
    request = Request(factory.get("/"))
    request._user = principal
    assert HasScope("customers:read").has_permission(request, view=None) is True


def test_has_scope_denies_when_scope_missing(organization):
    principal = PublicApiPrincipal(
        organization=organization, scopes=frozenset({"customers:read"}), credential_label="apikey:x"
    )
    request = Request(factory.get("/"))
    request._user = principal
    assert HasScope("customers:write").has_permission(request, view=None) is False
