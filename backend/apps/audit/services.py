"""Escritura y consulta de la auditoría (docs/logging.md, docs/security-iso27001.md A.8.15)."""

from __future__ import annotations

import uuid
from datetime import date

from django.db.models import QuerySet

from apps.audit.models import AuditAction, AuditLog
from core import exceptions as domain_exceptions
from core.context import get_correlation_id

# Parámetros de consulta admitidos por el listado y la exportación.
AUDIT_FILTER_PARAMS = ("date_from", "date_to", "user", "action", "entity_type", "entity_id", "request_id")


def client_ip(request) -> str | None:
    return request.META.get("REMOTE_ADDR")


def log_action(
    *,
    action: str,
    entity_type: str,
    entity_id: str = "",
    entity_label: str = "",
    organization=None,
    user=None,
    changes: dict | None = None,
    ip_address: str | None = None,
) -> AuditLog:
    """Punto único de escritura de auditoría. Ver docs/logging.md."""

    return AuditLog.objects.create(
        organization=organization,
        user=user,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id),
        entity_label=entity_label[:200],
        changes=changes or {},
        ip_address=ip_address,
        correlation_id=get_correlation_id(),
    )


def applied_filters(params) -> dict[str, str]:
    """Solo los filtros reconocidos y con valor (se guardan tal cual al auditar una exportación)."""
    return {key: params[key].strip() for key in AUDIT_FILTER_PARAMS if params.get(key, "").strip()}


def filter_audit_logs(queryset: QuerySet[AuditLog], params) -> QuerySet[AuditLog]:
    filters = applied_filters(params)

    if "date_from" in filters:
        queryset = queryset.filter(created_at__date__gte=_parse_date(filters["date_from"], "date_from"))
    if "date_to" in filters:
        queryset = queryset.filter(created_at__date__lte=_parse_date(filters["date_to"], "date_to"))
    if "user" in filters:
        queryset = queryset.filter(user_id=_parse_uuid(filters["user"], "user"))
    if "action" in filters:
        if filters["action"] not in AuditAction.values:
            raise domain_exceptions.ValidationError(
                "La acción indicada no existe.", details={"action": [filters["action"]]}
            )
        queryset = queryset.filter(action=filters["action"])
    if "entity_type" in filters:
        queryset = queryset.filter(entity_type=filters["entity_type"])
    if "entity_id" in filters:
        queryset = queryset.filter(entity_id=filters["entity_id"])
    if "request_id" in filters:
        # Acepta el código de soporte corto que muestra el frontend (8 primeros caracteres, en mayúsculas).
        queryset = queryset.filter(correlation_id__istartswith=filters["request_id"])
    return queryset


def audit_facets(queryset: QuerySet[AuditLog]) -> dict:
    """Valores disponibles para los filtros, solo de la auditoría visible (misma empresa)."""
    from apps.users.models import User

    entity_types = sorted(set(queryset.values_list("entity_type", flat=True)))
    users = User.objects.filter(id__in=queryset.exclude(user=None).values("user_id")).order_by("email")
    return {
        "entity_types": entity_types,
        "actions": [{"value": value, "label": str(label)} for value, label in AuditAction.choices],
        "users": [{"id": str(user.id), "email": user.email, "name": user.full_name} for user in users],
    }


def _parse_date(value: str, field: str) -> date:
    try:
        return date.fromisoformat(value)
    except ValueError as exc:
        raise domain_exceptions.ValidationError(
            f"Fecha inválida: '{value}' (formato esperado AAAA-MM-DD).", details={field: [value]}
        ) from exc


def _parse_uuid(value: str, field: str) -> uuid.UUID:
    try:
        return uuid.UUID(value)
    except ValueError as exc:
        raise domain_exceptions.ValidationError("Usuario inválido.", details={field: [value]}) from exc
