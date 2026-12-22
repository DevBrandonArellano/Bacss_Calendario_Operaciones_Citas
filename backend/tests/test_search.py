import pytest

from apps.customers.models import Customer
from core.search import match_all_terms

pytestmark = pytest.mark.django_db

FIELDS = ("first_name", "last_name", "document_number")


@pytest.fixture
def customers(organization):
    Customer.all_objects.create(
        organization=organization, first_name="Ana", last_name="Pérez", document_number="0102"
    )
    Customer.all_objects.create(
        organization=organization, first_name="Bruno", last_name="Pérez", document_number="0304"
    )


@pytest.mark.parametrize(
    "query,expected",
    [
        ("Ana", {"Ana"}),  # una palabra: cualquier campo
        ("Ana Pérez", {"Ana"}),  # nombre y apellido en campos distintos
        ("pérez ana", {"Ana"}),  # en cualquier orden y sin distinguir mayúsculas
        ("  Ana   Pérez ", {"Ana"}),  # espacios sobrantes
        ("Pérez", {"Ana", "Bruno"}),
        ("Ana Gómez", set()),  # todas las palabras deben coincidir
        ("Ana 0102", {"Ana"}),  # mezcla de nombre y documento
        ("", {"Ana", "Bruno"}),  # sin texto no filtra
    ],
)
def test_cada_palabra_debe_coincidir_en_algun_campo(customers, query, expected):
    result = match_all_terms(Customer.all_objects.all(), query, FIELDS)

    assert {c.first_name for c in result} == expected


def test_sin_campos_es_un_error_de_programacion(customers):
    with pytest.raises(ValueError):
        match_all_terms(Customer.all_objects.all(), "Ana", ())
