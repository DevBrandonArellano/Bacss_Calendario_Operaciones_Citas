import pytest
from rest_framework.mixins import CreateModelMixin
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.test import APIRequestFactory
from rest_framework.viewsets import GenericViewSet

from apps.integrations.authentication import PublicApiPrincipal
from apps.integrations.idempotency import IdempotentCreateMixin
from apps.integrations.models import ApiKey, IdempotencyKey

pytestmark = pytest.mark.django_db

_call_count = {"value": 0}


class _EchoViewSet(IdempotentCreateMixin, CreateModelMixin, GenericViewSet):
    def get_queryset(self):
        return IdempotencyKey.objects.none()

    def perform_idempotent_create(self, request, *args, **kwargs):
        _call_count["value"] += 1
        return Response({"created": _call_count["value"]}, status=201)


def _authenticated_request(organization, headers):
    """Construye un `Request` de DRF con `user`/`auth` ya resueltos.

    No se usa `force_authenticate` + `view()` porque `dispatch()` vuelve a
    envolver el request en un `Request` nuevo (`initialize_request`), lo que
    descarta cualquier `_user`/`_auth` fijado a mano de antemano. En su
    lugar, se llama directamente al método del viewset (sin pasar por
    `dispatch`), igual que hacen los tests de autenticación/permisos ya
    escritos en `test_authentication.py` y `test_permissions_and_throttling.py`.
    """

    factory = APIRequestFactory()
    key, _plaintext = ApiKey.generate(organization=organization, name="X", scopes=[])
    principal = PublicApiPrincipal(
        organization=organization, scopes=frozenset(), credential_label=f"apikey:{key.id}"
    )
    django_request = factory.post("/api/public/v1/appointments/", {}, format="json", **headers)
    drf_request = Request(django_request)
    drf_request._user = principal
    drf_request._auth = key
    return drf_request


def _view_instance():
    view = _EchoViewSet()
    view.action_map = {}
    view.format_kwarg = None
    return view


def test_idempotent_create_returns_same_response_on_repeat(organization):
    _call_count["value"] = 0
    headers = {"HTTP_IDEMPOTENCY_KEY": "abc-123"}

    response1 = _view_instance().create(_authenticated_request(organization, headers))
    response2 = _view_instance().create(_authenticated_request(organization, headers))

    assert response1.data == {"created": 1}
    assert response2.data == {"created": 1}
    assert _call_count["value"] == 1


def test_without_idempotency_header_executes_every_time(organization):
    _call_count["value"] = 0

    _view_instance().create(_authenticated_request(organization, {}))
    _view_instance().create(_authenticated_request(organization, {}))

    assert _call_count["value"] == 2
