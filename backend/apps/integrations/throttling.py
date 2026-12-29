from __future__ import annotations

import time

from rest_framework.throttling import SimpleRateThrottle

DEFAULT_PUBLIC_API_RATE_PER_MINUTE = 60


class PublicApiRateThrottle(SimpleRateThrottle):
    """60 req/min por defecto; configurable por organización vía
    `Organization.settings["public_api_plan"]["rate_per_minute"]`
    (docs/public-api.md, sección "Preparación para suscripciones").
    """

    scope = "public_api"

    def get_cache_key(self, request, view):
        credential = getattr(request, "auth", None)
        if credential is None:
            return None
        self._configure_rate(credential)
        ident = f"{type(credential).__name__}:{credential.id}"
        return self.cache_format % {"scope": self.scope, "ident": ident}

    def _configure_rate(self, credential) -> None:
        plan = (credential.organization.settings or {}).get("public_api_plan", {})
        rate_per_minute = plan.get("rate_per_minute", DEFAULT_PUBLIC_API_RATE_PER_MINUTE)
        self.num_requests = rate_per_minute
        self.duration = 60

    def allow_request(self, request, view):
        allowed = super().allow_request(request, view)
        if getattr(self, "key", None) is not None:
            remaining = max(self.num_requests - len(self.history), 0)
            reset_in = (
                int(self.duration - (time.time() - self.history[-1])) if self.history else self.duration
            )
            request._public_rate_limit = {
                "limit": self.num_requests,
                "remaining": remaining,
                "reset": max(reset_in, 0),
            }
        return allowed
