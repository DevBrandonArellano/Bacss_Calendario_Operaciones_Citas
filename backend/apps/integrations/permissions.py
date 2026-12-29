from __future__ import annotations

from rest_framework.permissions import BasePermission


class HasScope(BasePermission):
    """Exige que la credencial autenticada declare el scope indicado.

    Uso: `permission_classes = [HasScope("customers:write")]`.
    """

    def __init__(self, scope: str | None = None):
        self.scope = scope

    def __call__(self):
        return self

    def has_permission(self, request, view) -> bool:
        scope = self.scope or getattr(view, "required_scope", None)
        principal = request.user
        if not (principal and getattr(principal, "is_authenticated", False)):
            return False
        if scope is None:
            return True
        return scope in getattr(principal, "scopes", frozenset())
