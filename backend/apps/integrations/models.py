from __future__ import annotations

import secrets
import uuid

from django.contrib.auth.hashers import check_password, make_password
from django.db import models

from apps.integrations.scopes import validate_scopes
from core.models import TenantAwareModel, TimeStampedModel


class CredentialStatus(models.TextChoices):
    ACTIVE = "active", "Activa"
    REVOKED = "revoked", "Revocada"


def _generate_prefix() -> str:
    return secrets.token_hex(4)


def _generate_secret() -> str:
    return secrets.token_urlsafe(32)


class ApiKey(TimeStampedModel):
    """Credencial server-to-server simple (docs/public-api.md).

    No hereda de `TenantAwareModel`: se busca por `prefix` ANTES de que
    exista un tenant en contexto (mismo motivo que `apps.users.models.User`,
    ver `core/models.py`).
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.ForeignKey(
        "organizations.Organization", on_delete=models.CASCADE, related_name="api_keys"
    )
    name = models.CharField(max_length=100)
    prefix = models.CharField(max_length=16, unique=True, editable=False)
    secret_hash = models.CharField(max_length=255, editable=False)
    scopes = models.JSONField(default=list)
    status = models.CharField(
        max_length=20, choices=CredentialStatus.choices, default=CredentialStatus.ACTIVE
    )
    created_by_user = models.ForeignKey(
        "users.User", on_delete=models.SET_NULL, related_name="+", null=True, blank=True
    )
    last_used_at = models.DateTimeField(null=True, blank=True)
    revoked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.name} ({self.prefix})"

    @classmethod
    def generate(
        cls, *, organization, name: str, scopes: list[str], created_by_user=None
    ) -> tuple[ApiKey, str]:
        validate_scopes(scopes)
        secret = _generate_secret()
        prefix = _generate_prefix()
        while cls.objects.filter(prefix=prefix).exists():
            prefix = _generate_prefix()
        key = cls.objects.create(
            organization=organization,
            name=name,
            prefix=prefix,
            secret_hash=make_password(secret),
            scopes=scopes,
            created_by_user=created_by_user,
        )
        return key, f"{prefix}.{secret}"

    def verify_secret(self, secret: str) -> bool:
        return check_password(secret, self.secret_hash)

    @property
    def is_active(self) -> bool:
        return self.status == CredentialStatus.ACTIVE


class OAuthClient(TimeStampedModel):
    """Credencial OAuth2 client-credentials (docs/public-api.md). Mismo criterio que `ApiKey`."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.ForeignKey(
        "organizations.Organization", on_delete=models.CASCADE, related_name="oauth_clients"
    )
    name = models.CharField(max_length=100)
    client_id = models.CharField(max_length=32, unique=True, editable=False)
    client_secret_hash = models.CharField(max_length=255, editable=False)
    scopes = models.JSONField(default=list)
    status = models.CharField(
        max_length=20, choices=CredentialStatus.choices, default=CredentialStatus.ACTIVE
    )
    created_by_user = models.ForeignKey(
        "users.User", on_delete=models.SET_NULL, related_name="+", null=True, blank=True
    )
    revoked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.name} ({self.client_id})"

    @classmethod
    def generate(
        cls, *, organization, name: str, scopes: list[str], created_by_user=None
    ) -> tuple[OAuthClient, str]:
        validate_scopes(scopes)
        client_secret = _generate_secret()
        client_id = secrets.token_hex(8)
        while cls.objects.filter(client_id=client_id).exists():
            client_id = secrets.token_hex(8)
        client = cls.objects.create(
            organization=organization,
            name=name,
            client_id=client_id,
            client_secret_hash=make_password(client_secret),
            scopes=scopes,
            created_by_user=created_by_user,
        )
        return client, client_secret

    def verify_secret(self, client_secret: str) -> bool:
        return check_password(client_secret, self.client_secret_hash)

    @property
    def is_active(self) -> bool:
        return self.status == CredentialStatus.ACTIVE


class IdempotencyKey(TenantAwareModel, TimeStampedModel):
    """`(credential, key, endpoint) -> respuesta guardada`, ventana de 24h (docs/public-api.md)."""

    credential_label = models.CharField(max_length=64)
    key = models.CharField(max_length=255)
    endpoint = models.CharField(max_length=255)
    response_status = models.PositiveSmallIntegerField()
    response_body = models.JSONField(default=dict)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "credential_label", "key", "endpoint"],
                name="unique_idempotency_key_per_credential_endpoint",
            )
        ]
        indexes = [models.Index(fields=["created_at"], name="integrations_idem_created_idx")]
