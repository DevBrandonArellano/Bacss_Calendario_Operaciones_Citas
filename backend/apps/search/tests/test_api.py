import pytest
from django.urls import reverse
from rest_framework import status
from rest_framework_simplejwt.tokens import RefreshToken

from apps.branches.models import Branch
from apps.customers.models import Customer
from apps.modules.legal.models import LegalCase
from apps.modules.moto.models import Motorcycle
from apps.organizations.models import ModuleActivation, ModuleCode
from apps.services.models import Employee

pytestmark = pytest.mark.django_db


@pytest.fixture
def reception_client(api_client, organization, system_roles, make_user):
    user = make_user(organization, "recepcion@motorsecuador.test", roles=["reception"])
    token = RefreshToken.for_user(user)
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {token.access_token}")
    return api_client


class TestGlobalSearch:
    def test_query_muy_corta_devuelve_lista_vacia(self, auth_client):
        response = auth_client.get(reverse("global-search"), {"q": "a"})
        assert response.status_code == status.HTTP_200_OK
        assert response.data["results"] == []

    def test_encuentra_clientes_por_nombre(self, auth_client, organization):
        Customer.all_objects.create(organization=organization, first_name="Valentina", last_name="Ruiz")

        response = auth_client.get(reverse("global-search"), {"q": "Valentina"})

        assert response.status_code == status.HTTP_200_OK
        types = {item["type"] for item in response.data["results"]}
        assert "customer" in types

    def test_encuentra_clientes_por_nombre_y_apellido_juntos(self, auth_client, organization):
        # Regresión (E2E, 2026-12-21): «Valentina Ruiz» no encontraba nada en la búsqueda global.
        Customer.all_objects.create(organization=organization, first_name="Valentina", last_name="Ruiz")
        Customer.all_objects.create(organization=organization, first_name="Valentina", last_name="Mora")

        response = auth_client.get(reverse("global-search"), {"q": "Valentina Ruiz"})

        labels = [item["label"] for item in response.data["results"] if item["type"] == "customer"]
        assert labels == ["Valentina Ruiz"]

    def test_no_incluye_resultados_de_un_modulo_inactivo(self, auth_client, organization):
        # 'moto' no está activo para esta organización: no debe buscar Motorcycle.
        Motorcycle.all_objects.create(
            organization=organization,
            customer=Customer.all_objects.create(organization=organization, first_name="X", last_name="Y"),
            plate="XYZMOTO",
            brand="XYZMOTO",
            model="XYZMOTO",
        )

        response = auth_client.get(reverse("global-search"), {"q": "XYZMOTO"})

        types = {item["type"] for item in response.data["results"]}
        assert "motorcycle" not in types

    def test_incluye_motos_cuando_el_modulo_esta_activo(self, auth_client, organization):
        ModuleActivation.objects.create(organization=organization, module_code=ModuleCode.MOTO)
        customer = Customer.all_objects.create(organization=organization, first_name="X", last_name="Y")
        Motorcycle.all_objects.create(
            organization=organization, customer=customer, plate="ABCMOTO", brand="Yamaha", model="FZ"
        )

        response = auth_client.get(reverse("global-search"), {"q": "ABCMOTO"})

        types = {item["type"] for item in response.data["results"]}
        assert "motorcycle" in types

    def test_recepcion_no_ve_casos_legales_sin_permiso(self, reception_client, organization):
        ModuleActivation.objects.create(organization=organization, module_code=ModuleCode.LEGAL)
        branch = Branch.all_objects.create(organization=organization, name="Sede")
        customer = Customer.all_objects.create(organization=organization, first_name="X", last_name="Y")
        lawyer = Employee.all_objects.create(
            organization=organization, branch=branch, first_name="A", last_name="B"
        )
        LegalCase.all_objects.create(
            organization=organization,
            case_number="LEGSEARCH1",
            customer=customer,
            case_type="Civil",
            responsible_lawyer=lawyer,
        )

        response = reception_client.get(reverse("global-search"), {"q": "LEGSEARCH1"})

        types = {item["type"] for item in response.data["results"]}
        assert "legal_case" not in types

    def test_no_devuelve_resultados_de_otra_organizacion(self, auth_client, organization, other_organization):
        Customer.all_objects.create(organization=other_organization, first_name="Ajenisimo", last_name="Otro")

        response = auth_client.get(reverse("global-search"), {"q": "Ajenisimo"})

        assert response.data["results"] == []


def test_resultado_de_cita_incluye_la_fecha_para_abrirla_en_la_agenda(auth_client, organization):
    from datetime import date

    from apps.customers.tests.test_api import _appointment

    customer = Customer.all_objects.create(organization=organization, first_name="Zoila", last_name="Ruiz")
    appointment = _appointment(organization, customer, date(2026, 12, 21))

    response = auth_client.get(reverse("global-search"), {"q": "Zoila"})

    cita = next(item for item in response.data["results"] if item["type"] == "appointment")
    assert cita["id"] == str(appointment.id)
    assert cita["date"] == "2026-12-21"
