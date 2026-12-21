import pytest

from apps.audit.models import AuditAction, AuditLog
from apps.branches.models import Branch
from apps.clinical.models import ClinicalProfile
from apps.clinical.services import CreateClinicalProfileUseCase
from apps.customers.models import Customer
from apps.modules.dental.models import ArchiveStatus, DentalRecord
from apps.modules.dental.services import OpenDentalRecordRequest, OpenDentalRecordUseCase
from core import exceptions as domain_exceptions

pytestmark = pytest.mark.django_db


def _open(organization, customer, actor=None, **kwargs) -> DentalRecord:
    request = OpenDentalRecordRequest(customer_id=str(customer.id), **kwargs)
    return OpenDentalRecordUseCase(organization=organization, actor_user=actor).execute(request)


class TestAbrirExpediente:
    def test_crea_perfil_clinico_y_expediente(self, organization, customer, branch, dentist_user):
        record = _open(organization, customer, dentist_user, profile={"allergies": "Penicilina"})

        assert record.clinical_profile.customer_id == customer.id
        assert record.clinical_profile.allergies == "Penicilina"
        assert record.clinical_profile.clinical_record_number == "000001"
        assert record.archive_status == ArchiveStatus.ACTIVE
        assert record.opened_by == dentist_user

    def test_con_una_sola_sede_la_toma_por_defecto(self, organization, customer, branch):
        record = _open(organization, customer)

        assert record.opened_branch == branch

    def test_con_varias_sedes_y_sin_indicar_queda_vacia(self, organization, customer, branch):
        Branch.all_objects.create(organization=organization, name="Consultorio Norte")

        record = _open(organization, customer)

        assert record.opened_branch is None

    def test_usa_la_sede_indicada(self, organization, customer, branch):
        north = Branch.all_objects.create(organization=organization, name="Consultorio Norte")

        record = _open(organization, customer, branch_id=str(north.id))

        assert record.opened_branch == north

    def test_con_perfil_existente_aplica_los_datos_nuevos(self, organization, customer):
        CreateClinicalProfileUseCase(organization=organization).execute(
            customer_id=str(customer.id), data={"allergies": "Látex"}
        )

        record = _open(organization, customer, profile={"allergies": "Látex, penicilina"})

        assert record.clinical_profile.allergies == "Látex, penicilina"

    def test_reutiliza_el_perfil_clinico_existente(self, organization, customer):
        existing = CreateClinicalProfileUseCase(organization=organization).execute(
            customer_id=str(customer.id), data={"allergies": "Látex"}
        )

        record = _open(organization, customer)

        assert record.clinical_profile_id == existing.id
        assert ClinicalProfile.all_objects.filter(customer=customer).count() == 1

    def test_no_abre_dos_expedientes_para_el_mismo_paciente(self, organization, customer):
        _open(organization, customer)

        with pytest.raises(domain_exceptions.ConflictError):
            _open(organization, customer)

    def test_cliente_de_otra_empresa_no_existe(self, organization, other_organization):
        foreign = Customer.all_objects.create(
            organization=other_organization, first_name="Ana", last_name="Paz"
        )

        with pytest.raises(domain_exceptions.NotFoundError):
            _open(organization, foreign)

    def test_sede_de_otra_empresa_no_existe(self, organization, other_organization, customer):
        foreign_branch = Branch.all_objects.create(organization=other_organization, name="Ajena")

        with pytest.raises(domain_exceptions.NotFoundError):
            _open(organization, customer, branch_id=str(foreign_branch.id))

    def test_audita_la_apertura(self, organization, customer, dentist_user):
        record = _open(organization, customer, dentist_user)

        log = AuditLog.all_objects.get(entity_type="DentalRecord", entity_id=str(record.id))
        assert log.action == AuditAction.CREATE
        assert log.user == dentist_user
