from __future__ import annotations

from django.http import HttpRequest, HttpResponse

from core.context import (
    new_correlation_id,
    set_correlation_id,
    set_current_organization_id,
)

CORRELATION_ID_HEADER = "X-Request-Id"


class CorrelationIdMiddleware:
    """Genera (o propaga) un correlation-id por request y lo agrega a la respuesta."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        incoming = request.headers.get(CORRELATION_ID_HEADER)
        correlation_id = incoming if incoming else new_correlation_id()
        set_correlation_id(correlation_id)
        request.correlation_id = correlation_id

        response = self.get_response(request)
        response[CORRELATION_ID_HEADER] = correlation_id
        return response


class CurrentOrganizationMiddleware:
    """Resuelve la organización del usuario autenticado y la fija en el contexto.

    Regla crítica: el tenant se resuelve SIEMPRE del usuario autenticado,
    nunca de un header, query param o campo del body enviado por el
    cliente.

    Nota técnica: DRF autentica el request (JWT) dentro de su propio ciclo
    de `dispatch`, posterior a los middlewares de Django — por eso, para
    rutas de API, este middleware intenta autenticar el JWT él mismo (sin
    mutar `request.user`, que sigue resolviéndose normalmente vía sesión
    para el admin de Django). Si no hay JWT válido, se apoya en
    `request.user` (sesión) como fallback, típico del admin.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        organization_id = self._resolve_organization_id(request)
        set_current_organization_id(organization_id)
        return self.get_response(request)

    @staticmethod
    def _resolve_organization_id(request: HttpRequest) -> str | None:
        from rest_framework_simplejwt.authentication import JWTAuthentication
        from rest_framework_simplejwt.exceptions import InvalidToken, TokenError

        try:
            auth_result = JWTAuthentication().authenticate(request)
        except (InvalidToken, TokenError):
            auth_result = None

        if auth_result is not None:
            user, _token = auth_result
            return getattr(user, "organization_id", None)

        user = getattr(request, "user", None)
        if user is not None and getattr(user, "is_authenticated", False):
            return getattr(user, "organization_id", None)

        return CurrentOrganizationMiddleware._resolve_public_api_organization_id(request)

    @staticmethod
    def _resolve_public_api_organization_id(request: HttpRequest) -> str | None:
        from apps.integrations.authentication import resolve_public_credential

        cached = resolve_public_credential(request)
        if cached is None or isinstance(cached, Exception):
            return None
        principal, _credential = cached
        return str(principal.organization_id)
