from __future__ import annotations

from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta

import jwt
from django.conf import settings
from django.utils import timezone
from rest_framework import exceptions
from rest_framework.authentication import BaseAuthentication

from apps.integrations.models import ApiKey, CredentialStatus, OAuthClient

PUBLIC_JWT_TOKEN_TYPE = "public_access"
PUBLIC_JWT_ALGORITHM = "HS256"
PUBLIC_JWT_LIFETIME_SECONDS = 900


@dataclass(frozen=True)
class PublicApiPrincipal:
    """Sustituye a `request.user` en la API pública. No es un `apps.users.models.User`."""

    organization: object
    scopes: frozenset[str]
    credential_label: str
    is_authenticated: bool = field(default=True, init=False)
    is_platform_superadmin: bool = field(default=False, init=False)

    @property
    def organization_id(self):
        return self.organization.id


def _principal_for(credential: ApiKey | OAuthClient, *, label_prefix: str) -> PublicApiPrincipal:
    return PublicApiPrincipal(
        organization=credential.organization,
        scopes=frozenset(credential.scopes),
        credential_label=f"{label_prefix}:{credential.id}",
    )


def _authenticate_api_key(request) -> tuple[PublicApiPrincipal, ApiKey] | None:
    header = request.headers.get("Authorization", "")
    if not header.startswith("ApiKey "):
        return None
    raw = header[len("ApiKey ") :].strip()
    if "." not in raw:
        raise exceptions.AuthenticationFailed("Formato de API Key inválido.")
    prefix, secret = raw.split(".", 1)
    key = ApiKey.objects.filter(prefix=prefix).first()
    if key is None or not key.verify_secret(secret):
        raise exceptions.AuthenticationFailed("API Key inválida.")
    if key.status != CredentialStatus.ACTIVE:
        raise exceptions.AuthenticationFailed("API Key revocada.")
    ApiKey.objects.filter(pk=key.pk).update(last_used_at=timezone.now())
    return _principal_for(key, label_prefix="apikey"), key


def _authenticate_oauth_bearer(request) -> tuple[PublicApiPrincipal, OAuthClient] | None:
    header = request.headers.get("Authorization", "")
    if not header.startswith("Bearer "):
        return None
    token = header[len("Bearer ") :].strip()
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[PUBLIC_JWT_ALGORITHM])
    except jwt.InvalidTokenError:
        return None
    if payload.get("token_type") != PUBLIC_JWT_TOKEN_TYPE:
        # No es uno de nuestros tokens de client-credentials (p. ej. es un
        # access token interno de simplejwt) — no es nuestro caso, no falla.
        return None
    client = OAuthClient.objects.filter(client_id=payload.get("client_id")).first()
    if client is None or client.status != CredentialStatus.ACTIVE:
        raise exceptions.AuthenticationFailed("Cliente OAuth inválido o revocado.")
    return _principal_for(client, label_prefix="oauth"), client


def resolve_public_credential(request):
    """Resuelve y cachea en `request` la credencial pública (API Key u OAuth).

    Se llama dos veces por request (una vez desde
    `core.middleware.CurrentOrganizationMiddleware`, otra desde la clase de
    autenticación de DRF dentro del ciclo de la view) — el caché evita
    verificar el hash del secreto (deliberadamente costoso, PBKDF2) dos
    veces. Un fallo de autenticación también se cachea (como la excepción
    misma) para poder re-lanzarlo idéntico la segunda vez.
    """

    if not hasattr(request, "_public_api_auth"):
        try:
            request._public_api_auth = _authenticate_api_key(request) or _authenticate_oauth_bearer(request)
        except exceptions.AuthenticationFailed as exc:
            request._public_api_auth = exc
    return request._public_api_auth


class ApiKeyAuthentication(BaseAuthentication):
    def authenticate(self, request):
        cached = resolve_public_credential(request)
        if isinstance(cached, Exception):
            raise cached
        if cached is None:
            return None
        principal, credential = cached
        return (principal, credential) if isinstance(credential, ApiKey) else None


class PublicJWTAuthentication(BaseAuthentication):
    def authenticate(self, request):
        cached = resolve_public_credential(request)
        if isinstance(cached, Exception):
            raise cached
        if cached is None:
            return None
        principal, credential = cached
        return (principal, credential) if isinstance(credential, OAuthClient) else None


def issue_oauth_access_token(client: OAuthClient) -> tuple[str, int]:
    now = datetime.now(tz=UTC)
    payload = {
        "client_id": client.client_id,
        "org_id": str(client.organization_id),
        "scope": " ".join(client.scopes),
        "token_type": PUBLIC_JWT_TOKEN_TYPE,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(seconds=PUBLIC_JWT_LIFETIME_SECONDS)).timestamp()),
    }
    token = jwt.encode(payload, settings.SECRET_KEY, algorithm=PUBLIC_JWT_ALGORITHM)
    return token, PUBLIC_JWT_LIFETIME_SECONDS
