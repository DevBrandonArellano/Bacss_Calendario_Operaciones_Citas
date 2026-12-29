from __future__ import annotations

from rest_framework.viewsets import GenericViewSet

from apps.integrations.authentication import ApiKeyAuthentication, PublicJWTAuthentication
from apps.integrations.pagination import PublicApiPagination
from apps.integrations.throttling import PublicApiRateThrottle


class PublicApiBaseViewSet(GenericViewSet):
    authentication_classes = [ApiKeyAuthentication, PublicJWTAuthentication]
    throttle_classes = [PublicApiRateThrottle]
    pagination_class = PublicApiPagination

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        rate_info = getattr(request, "_public_rate_limit", None)
        if rate_info:
            response["X-RateLimit-Limit"] = str(rate_info["limit"])
            response["X-RateLimit-Remaining"] = str(rate_info["remaining"])
            response["X-RateLimit-Reset"] = str(rate_info["reset"])
            if response.status_code == 429:
                response["Retry-After"] = str(rate_info["reset"])
        return response
