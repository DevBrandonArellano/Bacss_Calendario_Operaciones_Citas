import pytest
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.branches.models import Branch
from apps.customers.models import Customer
from apps.organizations.models import ModuleActivation, ModuleCode


@pytest.fixture
def dental_active(organization):
    return ModuleActivation.objects.create(organization=organization, module_code=ModuleCode.DENTAL)


@pytest.fixture
def branch(organization):
    return Branch.all_objects.create(organization=organization, name="Consultorio Centro")


@pytest.fixture
def customer(organization):
    return Customer.all_objects.create(
        organization=organization, first_name="Lucía", last_name="Mora", document_number="0102030405"
    )


def _client_for(user) -> APIClient:
    # Cliente propio por usuario: un test puede combinar varios roles a la vez.
    client = APIClient()
    token = RefreshToken.for_user(user)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token.access_token}")
    return client


@pytest.fixture
def dentist_user(organization, system_roles, make_user):
    return make_user(organization, "odontologa@consultorio.test", roles=["professional"])


@pytest.fixture
def dentist_client(dentist_user):
    return _client_for(dentist_user)


@pytest.fixture
def reception_client(organization, system_roles, make_user):
    return _client_for(make_user(organization, "recepcion@consultorio.test", roles=["reception"]))


@pytest.fixture
def admin_client(org_admin_user):
    return _client_for(org_admin_user)
