"""Cálculo de qué cambió en un registro, para la auditoría.

Reglas: solo los campos que el usuario envió; nunca secretos (contraseñas,
tokens, hashes); valores acotados en longitud; relaciones por su nombre legible.
"""

from __future__ import annotations

from datetime import date, datetime, time
from decimal import Decimal

from django.db import models

SENSITIVE_FIELD_MARKERS = ("password", "token", "secret", "api_key", "hash")
MAX_VALUE_LENGTH = 200
_LABEL_ATTRIBUTES = ("full_name", "name", "case_number", "sku", "plate", "title", "email")


def is_sensitive(field: str) -> bool:
    return any(marker in field.lower() for marker in SENSITIVE_FIELD_MARKERS)


def entity_label(instance) -> str:
    """Nombre legible del registro («María Pérez», «CAM-001»); vacío si no hay uno razonable."""
    for attribute in _LABEL_ATTRIBUTES:
        value = getattr(instance, attribute, None)
        if isinstance(value, str) and value.strip():
            return value.strip()[:MAX_VALUE_LENGTH]
    if type(instance).__str__ is not models.Model.__str__:
        return str(instance)[:MAX_VALUE_LENGTH]
    return ""


def audit_value(value):
    if value is None or isinstance(value, bool | int | float):
        return value
    if isinstance(value, models.Model):
        return entity_label(value) or str(value.pk)
    if isinstance(value, list | tuple | set):
        return sorted(str(audit_value(item)) for item in value)
    if isinstance(value, datetime | date | time):
        return value.isoformat()
    if isinstance(value, Decimal):
        return str(value)
    return str(value)[:MAX_VALUE_LENGTH]


def read_field(instance, field: str):
    value = getattr(instance, field, None)
    manager_all = getattr(value, "all", None)
    if callable(manager_all) and not isinstance(value, models.Model):  # relación muchos a muchos
        value = list(manager_all())
    return audit_value(value)


def snapshot(instance, fields) -> dict:
    return {field: read_field(instance, field) for field in fields if not is_sensitive(field)}


def diff(before: dict, after: dict) -> dict:
    return {
        field: {"from": before[field], "to": after[field]}
        for field in after
        if field in before and before[field] != after[field]
    }
