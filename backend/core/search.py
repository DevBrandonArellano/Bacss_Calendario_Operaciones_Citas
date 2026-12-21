"""Búsqueda de texto libre compartida por la API (listados con `?q=` y búsqueda global)."""

from collections.abc import Sequence

from django.db.models import Q, QuerySet


def match_all_terms(queryset: QuerySet, query: str, fields: Sequence[str]) -> QuerySet:
    """Cada palabra de `query` debe coincidir (contiene, sin mayúsculas) en alguno de `fields`.

    Así «Ana Pérez» encuentra a Ana Pérez aunque nombre y apellido sean campos distintos, en
    cualquier orden. Sin texto no filtra.
    """
    if not fields:
        raise ValueError("match_all_terms necesita al menos un campo.")
    for term in query.split():
        match = Q()
        for field in fields:
            match |= Q(**{f"{field}__icontains": term})
        queryset = queryset.filter(match)
    return queryset
