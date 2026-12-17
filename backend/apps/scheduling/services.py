"""Reglas de negocio de horarios (docs/availability-engine.md).

Viven aquí, no en serializers ni vistas, para que cualquier canal (UI interna, admin,
API pública futura) aplique las mismas reglas.
"""

from __future__ import annotations

from datetime import time
from uuid import UUID

from apps.scheduling.models import Schedule
from core import exceptions as domain_exceptions


def ensure_valid_time_range(start_time: time | None, end_time: time | None) -> None:
    if start_time and end_time and start_time >= end_time:
        raise domain_exceptions.ValidationError("La hora de inicio debe ser anterior a la de fin.")


def ensure_schedule_has_owner(branch: object | None, employee: object | None) -> None:
    if not branch and not employee:
        raise domain_exceptions.ValidationError("Debe indicar una sucursal, un empleado, o ambos.")


def ensure_no_schedule_overlap(
    *,
    branch: object | None,
    employee: object | None,
    weekday: int,
    is_break: bool,
    start_time: time,
    end_time: time,
    exclude_id: UUID | None = None,
) -> None:
    """Dos tramos del mismo tipo (laboral o descanso), dueño y día no pueden cruzarse.

    El motor de disponibilidad sumaría el intervalo dos veces y generaría huecos duplicados.
    Tramos que solo se tocan (09-13 y 13-18) sí se permiten.
    """
    overlapping = Schedule.objects.filter(
        branch=branch,
        employee=employee,
        weekday=weekday,
        is_break=is_break,
        start_time__lt=end_time,
        end_time__gt=start_time,
    )
    if exclude_id is not None:
        overlapping = overlapping.exclude(pk=exclude_id)
    if overlapping.exists():
        kind = "descanso" if is_break else "horario"
        raise domain_exceptions.ValidationError(f"Ya existe un {kind} que se cruza con ese rango ese día.")
