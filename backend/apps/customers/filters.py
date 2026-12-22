import django_filters
from django.db.models import QuerySet

from apps.customers.models import Customer
from core.search import match_all_terms


class CustomerFilter(django_filters.FilterSet):
    class Meta:
        model = Customer
        fields = {
            "status": ["exact"],
            "branch": ["exact"],
        }


SEARCH_FIELDS = ("first_name", "last_name", "document_number", "phone", "email")


def search_customers(queryset: QuerySet[Customer], query: str) -> QuerySet[Customer]:
    """Búsqueda rápida de clientes: ver `core.search.match_all_terms`."""
    return match_all_terms(queryset, query, SEARCH_FIELDS)
