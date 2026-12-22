import pytest

from apps.audit.models import AuditAction, AuditLog
from apps.clinical.models import ClinicalProfile
from apps.clinical.services import (
    CLINICAL_REDACTED,
    CreateClinicalProfileUseCase,
    UpdateClinicalProfileUseCase,
    next_clinical_record_number,
)
from apps.customers.models import Customer
from core import exceptions as domain_exceptions

pytestmark = pytest.mark.django_db


@pytest.fixture
def customer(organization):
    return Customer.all_objects.create(organization=organization, first_name="Lucía", last_name="Mora")


@pytest.fixture
def other_customer(organization):
    return Customer.all_objects.create(organization=organization, first_name="Pedro", last_name="Vera")


class TestNumeroDeHistoriaClinica:
    def test_el_primero_de_la_empresa_es_000001(self, organization):
        assert next_clinical_record_number(organization) == "000001"

    def test_es_secuencial_por_empresa(self, organization, customer, other_customer):
        use_case = CreateClinicalProfileUseCase(organization=organization)
        first = use_case.execute(customer_id=str(customer.id), data={})
        second = use_case.execute(customer_id=str(other_customer.id), data={})

        assert (first.clinical_record_number, second.clinical_record_number) == ("000001", "000002")

    def test_cada_empresa_tiene_su_propia_secuencia(self, organization, other_organization, customer):
        CreateClinicalProfileUseCase(organization=organization).execute(customer_id=str(customer.id), data={})
        foreign = Customer.all_objects.create(
            organization=other_organization, first_name="Ana", last_name="Paz"
        )

        profile = CreateClinicalProfileUseCase(organization=other_organization).execute(
            customer_id=str(foreign.id), data={}
        )

        assert profile.clinical_record_number == "000001"


class TestCrearPerfilClinico:
    def test_guarda_los_datos_clinicos(self, organization, customer):
        profile = CreateClinicalProfileUseCase(organization=organization).execute(
            customer_id=str(customer.id), data={"allergies": "Penicilina", "sex": "female"}
        )

        assert profile.allergies == "Penicilina"
        assert profile.organization_id == organization.id

    def test_cliente_de_otra_empresa_no_existe(self, organization, other_organization):
        foreign = Customer.all_objects.create(
            organization=other_organization, first_name="Ana", last_name="Paz"
        )

        with pytest.raises(domain_exceptions.NotFoundError):
            CreateClinicalProfileUseCase(organization=organization).execute(
                customer_id=str(foreign.id), data={}
            )

    def test_un_cliente_solo_tiene_un_perfil(self, organization, customer):
        use_case = CreateClinicalProfileUseCase(organization=organization)
        use_case.execute(customer_id=str(customer.id), data={})

        with pytest.raises(domain_exceptions.ConflictError):
            use_case.execute(customer_id=str(customer.id), data={})

    def test_audita_sin_guardar_el_contenido_clinico(self, organization, customer):
        profile = CreateClinicalProfileUseCase(organization=organization).execute(
            customer_id=str(customer.id), data={"allergies": "Penicilina"}
        )

        log = AuditLog.all_objects.get(entity_type="ClinicalProfile", entity_id=str(profile.id))
        assert log.action == AuditAction.CREATE
        assert "Penicilina" not in str(log.changes)
        assert log.changes["allergies"] == {"to": CLINICAL_REDACTED}


class TestActualizarPerfilClinico:
    def test_actualiza_y_audita_solo_los_campos_cambiados(self, organization, customer):
        profile = CreateClinicalProfileUseCase(organization=organization).execute(
            customer_id=str(customer.id), data={"allergies": "Ninguna", "current_medication": "Ibuprofeno"}
        )

        UpdateClinicalProfileUseCase(organization=organization).execute(
            profile, {"allergies": "Látex", "current_medication": "Ibuprofeno"}
        )

        profile.refresh_from_db()
        assert profile.allergies == "Látex"
        log = AuditLog.all_objects.filter(entity_type="ClinicalProfile", action=AuditAction.UPDATE).get()
        assert set(log.changes) == {"allergies"}
        assert "Látex" not in str(log.changes)

    def test_sin_cambios_no_audita(self, organization, customer):
        profile = CreateClinicalProfileUseCase(organization=organization).execute(
            customer_id=str(customer.id), data={"allergies": "Ninguna"}
        )

        UpdateClinicalProfileUseCase(organization=organization).execute(profile, {"allergies": "Ninguna"})

        assert not AuditLog.all_objects.filter(
            entity_type="ClinicalProfile", action=AuditAction.UPDATE
        ).exists()

    def test_no_permite_cambiar_el_numero_de_historia(self, organization, customer):
        profile = CreateClinicalProfileUseCase(organization=organization).execute(
            customer_id=str(customer.id), data={}
        )

        with pytest.raises(domain_exceptions.ValidationError):
            UpdateClinicalProfileUseCase(organization=organization).execute(
                profile, {"clinical_record_number": "999999"}
            )

        assert ClinicalProfile.all_objects.get(id=profile.id).clinical_record_number == "000001"
