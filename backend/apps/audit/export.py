"""Exportación CSV de la auditoría (abre bien en Excel: UTF-8 con BOM)."""

from __future__ import annotations

import csv
import io
from collections.abc import Callable, Iterable, Iterator

from django.utils import timezone

from apps.audit.models import AuditLog

MAX_EXPORT_ROWS = 10_000
HEADER = (
    "Fecha",
    "Usuario",
    "Acción",
    "Tipo de registro",
    "Registro",
    "ID del registro",
    "Cambios",
    "IP",
    "Código de solicitud",
)
# Celdas que Excel interpretaría como fórmula (inyección CSV, OWASP).
_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def _safe(value) -> str:
    text = "" if value is None else str(value)
    return f"'{text}" if text.startswith(_FORMULA_PREFIXES) else text


def _row(entry: AuditLog, changes_to_text: Callable[[dict], str]) -> list[str]:
    user = entry.user
    return [
        timezone.localtime(entry.created_at).strftime("%Y-%m-%d %H:%M:%S"),
        _safe(user.email if user else "Sistema"),
        _safe(entry.get_action_display()),
        _safe(entry.entity_type),
        _safe(entry.entity_label),
        _safe(entry.entity_id),
        _safe(changes_to_text(entry.changes) if entry.changes else ""),
        _safe(entry.ip_address),
        _safe(entry.correlation_id),
    ]


def csv_rows(entries: Iterable[AuditLog], *, changes_to_text: Callable[[dict], str]) -> Iterator[str]:
    buffer = io.StringIO()
    writer = csv.writer(buffer)

    def flush() -> str:
        value = buffer.getvalue()
        buffer.seek(0)
        buffer.truncate(0)
        return value

    writer.writerow(HEADER)
    yield "﻿" + flush()
    for entry in entries:
        writer.writerow(_row(entry, changes_to_text))
        yield flush()
