import pytest
from django.urls import reverse
from rest_framework import status

from apps.audit.models import AuditAction, AuditLog
from apps.customers.models import Customer
from apps.modules.dental.services import OpenDentalRecordRequest, OpenDentalRecordUseCase

pytestmark = pytest.mark.django_db

LIST_URL = "dental-record-list"


def _open_record(organization, customer, **profile):
    return OpenDentalRecordUseCase(organization=organization).execute(
        OpenDentalRecordRequest(customer_id=str(customer.id), profile=profile)
    )


def _detail_url(record) -> str:
    return reverse("dental-record-detail", args=[record.id])


class TestModuloInactivo:
    def test_sin_modulo_activo_devuelve_404(self, dentist_client):
        response = dentist_client.get(reverse(LIST_URL))

        assert response.status_code == status.HTTP_404_NOT_FOUND


class TestPermisosPorRol:
    """Tabla de decisión rol × acción (docs/test-plan.md): la historia es solo del personal clínico."""

    @pytest.mark.parametrize("client_fixture", ["reception_client", "admin_client"])
    def test_roles_administrativos_no_listan_expedientes(self, request, client_fixture, dental_active):
        client = request.getfixturevalue(client_fixture)

        assert client.get(reverse(LIST_URL)).status_code == status.HTTP_403_FORBIDDEN

    @pytest.mark.parametrize("client_fixture", ["reception_client", "admin_client"])
    def test_roles_administrativos_no_abren_el_expediente(
        self, request, client_fixture, dental_active, organization, customer
    ):
        record = _open_record(organization, customer)
        client = request.getfixturevalue(client_fixture)

        assert client.get(_detail_url(record)).status_code == status.HTTP_403_FORBIDDEN

    def test_recepcion_no_crea_expedientes(self, reception_client, dental_active, customer):
        response = reception_client.post(reverse(LIST_URL), {"customer": str(customer.id)}, format="json")

        assert response.status_code == status.HTTP_403_FORBIDDEN


class TestAbrirExpedienteApi:
    def test_la_odontologa_abre_el_expediente(self, dentist_client, dental_active, customer, organization):
        response = dentist_client.post(
            reverse(LIST_URL),
            {"customer": str(customer.id), "profile": {"allergies": "Penicilina", "sex": "female"}},
            format="json",
        )

        assert response.status_code == status.HTTP_201_CREATED
        assert response.data["clinical_record_number"] == "000001"
        assert response.data["profile"]["allergies"] == "Penicilina"
        assert response.data["customer_name"] == "Lucía Mora"

    def test_ignora_la_organizacion_enviada_en_el_body(
        self, dentist_client, dental_active, customer, organization, other_organization
    ):
        response = dentist_client.post(
            reverse(LIST_URL),
            {"customer": str(customer.id), "organization": str(other_organization.id)},
            format="json",
        )

        assert response.status_code == status.HTTP_201_CREATED
        from apps.modules.dental.models import DentalRecord

        assert DentalRecord.all_objects.get(id=response.data["id"]).organization_id == organization.id

    def test_segundo_expediente_del_mismo_paciente_devuelve_409(
        self, dentist_client, dental_active, customer
    ):
        dentist_client.post(reverse(LIST_URL), {"customer": str(customer.id)}, format="json")

        response = dentist_client.post(reverse(LIST_URL), {"customer": str(customer.id)}, format="json")

        assert response.status_code == status.HTTP_409_CONFLICT

    def test_sexo_invalido_devuelve_400(self, dentist_client, dental_active, customer):
        response = dentist_client.post(
            reverse(LIST_URL), {"customer": str(customer.id), "profile": {"sex": "otro-valor"}}, format="json"
        )

        assert response.status_code == status.HTTP_400_BAD_REQUEST


class TestConsultarExpediente:
    def test_el_listado_no_expone_datos_clinicos(self, dentist_client, dental_active, organization, customer):
        _open_record(organization, customer, allergies="Penicilina")

        response = dentist_client.get(reverse(LIST_URL))

        assert response.status_code == status.HTTP_200_OK
        item = response.data["results"][0]
        assert "profile" not in item
        assert "Penicilina" not in str(item)

    def test_busca_por_cedula_nombre_o_numero_de_historia(
        self, dentist_client, dental_active, organization, customer
    ):
        _open_record(organization, customer)
        other = Customer.all_objects.create(organization=organization, first_name="Pedro", last_name="Vera")
        _open_record(organization, other)

        for term in ("0102030405", "Mora", "000001"):
            results = dentist_client.get(reverse(LIST_URL), {"search": term}).data["results"]
            assert [r["customer_name"] for r in results] == ["Lucía Mora"], term

    def test_abrir_el_detalle_queda_auditado(
        self, dentist_client, dentist_user, dental_active, organization, customer
    ):
        record = _open_record(organization, customer, allergies="Penicilina")

        response = dentist_client.get(_detail_url(record))

        assert response.status_code == status.HTTP_200_OK
        assert response.data["profile"]["allergies"] == "Penicilina"
        log = AuditLog.all_objects.get(
            entity_type="DentalRecord", entity_id=str(record.id), action=AuditAction.READ
        )
        assert log.user == dentist_user
        assert "Penicilina" not in str(log.changes)

    def test_aislamiento_entre_empresas(self, dentist_client, dental_active, other_organization):
        foreign = Customer.all_objects.create(
            organization=other_organization, first_name="Ana", last_name="Paz"
        )
        foreign_record = _open_record(other_organization, foreign)

        assert dentist_client.get(reverse(LIST_URL)).data["results"] == []
        assert dentist_client.get(_detail_url(foreign_record)).status_code == status.HTTP_404_NOT_FOUND


class TestActualizarPerfilClinicoApi:
    def test_actualiza_antecedentes(self, dentist_client, dental_active, organization, customer):
        record = _open_record(organization, customer)

        response = dentist_client.patch(
            reverse("dental-record-profile", args=[record.id]),
            {"allergies": "Látex", "family_history": "Diabetes"},
            format="json",
        )

        assert response.status_code == status.HTTP_200_OK
        assert response.data["profile"]["allergies"] == "Látex"
        assert response.data["profile"]["family_history"] == "Diabetes"

    def test_el_numero_de_historia_es_de_solo_lectura(
        self, dentist_client, dental_active, organization, customer
    ):
        record = _open_record(organization, customer)

        response = dentist_client.patch(
            reverse("dental-record-profile", args=[record.id]),
            {"clinical_record_number": "999"},
            format="json",
        )

        assert response.status_code == status.HTTP_200_OK
        assert response.data["clinical_record_number"] == "000001"

    def test_recepcion_no_edita_antecedentes(self, reception_client, dental_active, organization, customer):
        record = _open_record(organization, customer)

        response = reception_client.patch(
            reverse("dental-record-profile", args=[record.id]), {"allergies": "x"}, format="json"
        )

        assert response.status_code == status.HTTP_403_FORBIDDEN


class TestDocumentosDelExpediente:
    def test_la_odontologa_adjunta_y_la_recepcion_no_ve(
        self, dentist_client, reception_client, dental_active, organization, customer
    ):
        from django.core.files.uploadedfile import SimpleUploadedFile

        record = _open_record(organization, customer)
        upload = SimpleUploadedFile("rx.png", b"\x89PNG fake", content_type="image/png")

        created = dentist_client.post(
            reverse("document-list"),
            {
                "owner_type": "dental_record",
                "owner_id": str(record.id),
                "name": "Radiografía",
                "file": upload,
            },
            format="multipart",
        )
        listed = reception_client.get(
            reverse("document-list"), {"owner_type": "dental_record", "owner_id": str(record.id)}
        )

        assert created.status_code == status.HTTP_201_CREATED
        assert listed.status_code == status.HTTP_403_FORBIDDEN
