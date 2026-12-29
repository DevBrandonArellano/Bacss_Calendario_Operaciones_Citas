from __future__ import annotations

from django.utils import timezone
from rest_framework.mixins import CreateModelMixin, DestroyModelMixin, ListModelMixin
from rest_framework.response import Response
from rest_framework.viewsets import GenericViewSet

from apps.audit.models import AuditAction
from apps.audit.services import log_action
from apps.integrations.admin_serializers import (
    ApiKeySerializer,
    CreateApiKeySerializer,
    CreateOAuthClientSerializer,
    OAuthClientSerializer,
)
from apps.integrations.models import ApiKey, CredentialStatus, OAuthClient
from core.permissions import HasPermission


class ApiKeyAdminViewSet(CreateModelMixin, ListModelMixin, DestroyModelMixin, GenericViewSet):
    serializer_class = ApiKeySerializer
    permission_classes = [HasPermission("integrations:manage")]

    def get_queryset(self):
        return ApiKey.objects.filter(organization=self.request.user.organization)

    def create(self, request, *args, **kwargs):
        payload = CreateApiKeySerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        key, plaintext = ApiKey.generate(
            organization=request.user.organization,
            name=payload.validated_data["name"],
            scopes=payload.validated_data["scopes"],
            created_by_user=request.user,
        )
        log_action(
            action=AuditAction.CREATE,
            entity_type="ApiKey",
            entity_id=str(key.id),
            organization=request.user.organization,
            user=request.user,
            changes={"name": key.name, "scopes": key.scopes},
        )
        data = ApiKeySerializer(key).data
        data["secret"] = plaintext
        return Response(data, status=201)

    def destroy(self, request, *args, **kwargs):
        key = self.get_object()
        key.status = CredentialStatus.REVOKED
        key.revoked_at = timezone.now()
        key.save(update_fields=["status", "revoked_at"])
        log_action(
            action=AuditAction.UPDATE,
            entity_type="ApiKey",
            entity_id=str(key.id),
            organization=request.user.organization,
            user=request.user,
            changes={"status": "revoked"},
        )
        return Response(status=204)


class OAuthClientAdminViewSet(CreateModelMixin, ListModelMixin, DestroyModelMixin, GenericViewSet):
    serializer_class = OAuthClientSerializer
    permission_classes = [HasPermission("integrations:manage")]

    def get_queryset(self):
        return OAuthClient.objects.filter(organization=self.request.user.organization)

    def create(self, request, *args, **kwargs):
        payload = CreateOAuthClientSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        client, secret = OAuthClient.generate(
            organization=request.user.organization,
            name=payload.validated_data["name"],
            scopes=payload.validated_data["scopes"],
            created_by_user=request.user,
        )
        log_action(
            action=AuditAction.CREATE,
            entity_type="OAuthClient",
            entity_id=str(client.id),
            organization=request.user.organization,
            user=request.user,
            changes={"name": client.name, "scopes": client.scopes},
        )
        data = OAuthClientSerializer(client).data
        data["client_secret"] = secret
        return Response(data, status=201)

    def destroy(self, request, *args, **kwargs):
        client = self.get_object()
        client.status = CredentialStatus.REVOKED
        client.revoked_at = timezone.now()
        client.save(update_fields=["status", "revoked_at"])
        log_action(
            action=AuditAction.UPDATE,
            entity_type="OAuthClient",
            entity_id=str(client.id),
            organization=request.user.organization,
            user=request.user,
            changes={"status": "revoked"},
        )
        return Response(status=204)
