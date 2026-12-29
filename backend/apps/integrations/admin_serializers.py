from __future__ import annotations

from rest_framework import serializers

from apps.integrations.models import ApiKey, OAuthClient


class ApiKeySerializer(serializers.ModelSerializer):
    class Meta:
        model = ApiKey
        fields = ["id", "name", "prefix", "scopes", "status", "last_used_at", "revoked_at", "created_at"]
        read_only_fields = fields


class CreateApiKeySerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100)
    scopes = serializers.ListField(child=serializers.CharField(), allow_empty=False)


class OAuthClientSerializer(serializers.ModelSerializer):
    class Meta:
        model = OAuthClient
        fields = ["id", "name", "client_id", "scopes", "status", "revoked_at", "created_at"]
        read_only_fields = fields


class CreateOAuthClientSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100)
    scopes = serializers.ListField(child=serializers.CharField(), allow_empty=False)
