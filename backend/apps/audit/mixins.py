"""Auditoría automática de altas, cambios y bajas en vistas CRUD de DRF.

Es transversal (como los permisos), no regla de negocio: solo observa lo que la
vista ya hace y lo registra en `AuditLog`. Las operaciones con caso de uso propio
(citas, pagos, pedidos, órdenes, pruebas) ya auditan dentro del servicio y no
usan este mixin, para no duplicar registros.
"""

from __future__ import annotations

from apps.audit import tracking
from apps.audit.models import AuditAction
from apps.audit.services import client_ip, log_action

# Cambiar estos campos altera lo que el usuario puede hacer: se registra como cambio de permisos.
_PERMISSION_FIELDS = frozenset({"roles", "is_active"})


class AuditedModelMixin:
    def perform_create(self, serializer):
        super().perform_create(serializer)
        instance = serializer.instance
        after = tracking.snapshot(instance, serializer.validated_data.keys())
        self._audit(AuditAction.CREATE, instance, {field: {"to": value} for field, value in after.items()})

    def perform_update(self, serializer):
        fields = list(serializer.validated_data.keys())
        before = tracking.snapshot(serializer.instance, fields)
        super().perform_update(serializer)
        changes = tracking.diff(before, tracking.snapshot(serializer.instance, fields))
        if not changes:
            return  # guardar sin cambios reales no es un evento auditable
        action = AuditAction.PERMISSION_CHANGE if _PERMISSION_FIELDS & changes.keys() else AuditAction.UPDATE
        self._audit(action, serializer.instance, changes)

    def perform_destroy(self, instance):
        entity_id, label = str(instance.pk), tracking.entity_label(instance)
        # Se registra después: si el borrado se rechaza (registro en uso), no hubo eliminación.
        super().perform_destroy(instance)
        self._audit(AuditAction.DELETE, instance, {}, entity_id=entity_id, label=label)

    def _audit(self, action, instance, changes, *, entity_id=None, label=None):
        user = self.request.user
        log_action(
            action=action,
            entity_type=type(instance).__name__,
            entity_id=entity_id or str(instance.pk),
            entity_label=label if label is not None else tracking.entity_label(instance),
            organization=getattr(user, "organization", None),
            user=user,
            changes=changes,
            ip_address=client_ip(self.request),
        )
