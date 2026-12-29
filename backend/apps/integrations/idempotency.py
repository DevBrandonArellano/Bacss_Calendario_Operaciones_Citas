from __future__ import annotations

from datetime import timedelta

from django.utils import timezone
from rest_framework.response import Response

from apps.integrations.models import IdempotencyKey

IDEMPOTENCY_WINDOW = timedelta(hours=24)
IDEMPOTENCY_HEADER = "Idempotency-Key"


class IdempotentCreateMixin:
    """Reintentos de red seguros en `create()`: misma `Idempotency-Key` → misma respuesta, sin
    re-ejecutar el efecto.

    Las subclases NO deben sobreescribir `create()` directamente: en Python,
    un método definido en la propia subclase siempre oculta al de un mixin
    base sin importar el orden de las clases base (no es un problema de
    orden de MRO, es resolución normal de atributos). Por eso este mixin
    delega en `perform_idempotent_create()`, que sí es seguro de
    sobreescribir en la subclase.
    """

    def create(self, request, *args, **kwargs):
        idempotency_key = request.headers.get(IDEMPOTENCY_HEADER)
        if not idempotency_key:
            return self.perform_idempotent_create(request, *args, **kwargs)

        credential = request.auth
        cutoff = timezone.now() - IDEMPOTENCY_WINDOW
        existing = IdempotencyKey.objects.filter(
            organization=credential.organization,
            credential_label=request.user.credential_label,
            key=idempotency_key,
            endpoint=request.path,
            created_at__gte=cutoff,
        ).first()
        if existing is not None:
            return Response(existing.response_body, status=existing.response_status)

        response = self.perform_idempotent_create(request, *args, **kwargs)
        if response.status_code < 400:
            IdempotencyKey.objects.create(
                organization=credential.organization,
                credential_label=request.user.credential_label,
                key=idempotency_key,
                endpoint=request.path,
                response_status=response.status_code,
                response_body=response.data,
            )
        return response

    def perform_idempotent_create(self, request, *args, **kwargs):
        """Hook de creación real. Por defecto delega en `CreateModelMixin.create()`
        (vía `super()`); una subclase que necesite lógica de creación propia
        debe sobreescribir ESTE método, nunca `create()`."""

        return super().create(request, *args, **kwargs)
