from __future__ import annotations

from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.integrations.authentication import issue_oauth_access_token
from apps.integrations.models import CredentialStatus, OAuthClient
from core import exceptions as domain_exceptions


class TokenRequestSerializer(serializers.Serializer):
    grant_type = serializers.ChoiceField(choices=["client_credentials"])
    client_id = serializers.CharField()
    client_secret = serializers.CharField()


class TokenView(APIView):
    """`POST /api/public/v1/oauth/token/` — OAuth2 client-credentials (docs/public-api.md)."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        payload = TokenRequestSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data

        client = OAuthClient.objects.filter(client_id=data["client_id"]).first()
        if (
            client is None
            or client.status != CredentialStatus.ACTIVE
            or not client.verify_secret(data["client_secret"])
        ):
            raise domain_exceptions.PermissionDeniedError("Credenciales de cliente inválidas.")

        access_token, expires_in = issue_oauth_access_token(client)
        return Response(
            {
                "access_token": access_token,
                "token_type": "Bearer",
                "expires_in": expires_in,
                "scope": " ".join(client.scopes),
            }
        )
