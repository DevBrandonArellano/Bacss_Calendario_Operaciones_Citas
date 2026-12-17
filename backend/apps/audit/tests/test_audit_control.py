"""Control de auditoría: qué se registra, cómo se consulta y cómo se exporta (docs/logging.md)."""

import csv
import io
from datetime import timedelta

import pytest
from django.urls import reverse
from django.utils import timezone
from rest_framework import status

from apps.audit.models import AuditAction, AuditLog
from apps.audit.services import log_action

pytestmark = pytest.mark.django_db


def _logs(**filters):
    return AuditLog.all_objects.filter(**filters)


# --- Qué se registra ---------------------------------------------------------


def test_crear_editar_y_eliminar_un_cliente_queda_auditado_con_el_cambio(auth_client, org_admin_user):
    created = auth_client.post(
        reverse("customer-list"),
        {"first_name": "María", "last_name": "Pérez", "phone": "0991"},
        format="json",
    )
    customer_id = created.json()["id"]

    auth_client.patch(reverse("customer-detail", args=[customer_id]), {"phone": "0992"}, format="json")
    auth_client.delete(reverse("customer-detail", args=[customer_id]))

    create = _logs(action=AuditAction.CREATE, entity_type="Customer", entity_id=customer_id).get()
    assert create.user == org_admin_user
    assert create.entity_label == "María Pérez"
    assert create.changes["first_name"] == {"to": "María"}

    update = _logs(action=AuditAction.UPDATE, entity_type="Customer", entity_id=customer_id).get()
    assert update.changes == {"phone": {"from": "0991", "to": "0992"}}

    delete = _logs(action=AuditAction.DELETE, entity_type="Customer", entity_id=customer_id).get()
    assert delete.entity_label == "María Pérez"


def test_un_guardado_sin_cambios_reales_no_genera_ruido(auth_client):
    customer_id = auth_client.post(
        reverse("customer-list"), {"first_name": "Ana", "last_name": "Ruiz"}, format="json"
    ).json()["id"]

    auth_client.patch(reverse("customer-detail", args=[customer_id]), {"first_name": "Ana"}, format="json")

    assert not _logs(action=AuditAction.UPDATE, entity_id=customer_id).exists()


def test_un_borrado_rechazado_no_se_registra_como_eliminacion(auth_client, organization):
    from tests.test_error_handling import _employee_with_appointment

    employee, _service, _customer = _employee_with_appointment(organization)

    response = auth_client.delete(reverse("employee-detail", args=[employee.id]))

    assert response.status_code == status.HTTP_409_CONFLICT
    assert not _logs(action=AuditAction.DELETE, entity_id=str(employee.id)).exists()


def test_los_campos_sensibles_nunca_se_guardan_en_la_auditoria(auth_client, system_roles):
    auth_client.post(
        reverse("user-list"),
        {"email": "nuevo@test.com", "first_name": "N", "last_name": "U", "password": "Password123!"},
        format="json",
    )

    entry = _logs(action=AuditAction.CREATE, entity_type="User").get()
    assert "password" not in entry.changes
    assert "Password123!" not in str(entry.changes)


def test_intento_de_inicio_de_sesion_fallido_queda_auditado_sin_la_contrasena(
    api_client, organization, make_user
):
    user = make_user(organization, "victima@test.com")

    api_client.post(
        reverse("auth-login"), {"email": "victima@test.com", "password": "mala-123"}, format="json"
    )

    entry = _logs(action=AuditAction.LOGIN_FAILED).get()
    assert entry.organization == organization
    assert entry.entity_id == str(user.id)
    assert entry.changes == {"email": "victima@test.com"}
    assert "mala-123" not in str(entry.changes)


def test_intento_fallido_con_email_inexistente_queda_como_evento_de_plataforma(api_client):
    api_client.post(reverse("auth-login"), {"email": "nadie@test.com", "password": "x"}, format="json")

    entry = _logs(action=AuditAction.LOGIN_FAILED).get()
    assert entry.organization is None
    assert entry.changes == {"email": "nadie@test.com"}


# --- Consulta con filtros ----------------------------------------------------


@pytest.fixture
def varied_logs(organization, org_admin_user, make_user):
    other_user = make_user(organization, "otro@test.com")
    log_action(
        action=AuditAction.UPDATE,
        entity_type="Customer",
        entity_id="c1",
        organization=organization,
        user=org_admin_user,
    )
    log_action(
        action=AuditAction.DELETE,
        entity_type="Service",
        entity_id="s1",
        organization=organization,
        user=other_user,
    )
    log_action(
        action=AuditAction.LOGIN,
        entity_type="User",
        entity_id="u1",
        organization=organization,
        user=org_admin_user,
    )
    return {"other_user": other_user}


def _results(auth_client, **params):
    response = auth_client.get(reverse("audit-log-list"), params)
    assert response.status_code == status.HTTP_200_OK
    return response.json()["results"]


def test_filtra_por_accion_tipo_de_registro_y_usuario(auth_client, varied_logs):
    assert [r["entity_type"] for r in _results(auth_client, action="delete")] == ["Service"]
    assert [r["action"] for r in _results(auth_client, entity_type="Customer")] == ["update"]
    by_user = _results(auth_client, user=str(varied_logs["other_user"].id))
    assert [r["entity_id"] for r in by_user] == ["s1"]


def test_filtra_por_rango_de_fechas(auth_client, varied_logs):
    today = timezone.localdate()

    assert len(_results(auth_client, date_from=today.isoformat(), date_to=today.isoformat())) == 3
    assert _results(auth_client, date_from=(today + timedelta(days=1)).isoformat()) == []


def test_el_codigo_de_soporte_lleva_al_registro_de_esa_peticion(auth_client, organization, org_admin_user):
    from core.context import set_correlation_id

    set_correlation_id("0804f8ac-7ce6-4682-90df-92ea51a63305")
    log_action(
        action=AuditAction.UPDATE, entity_type="Payment", organization=organization, user=org_admin_user
    )
    set_correlation_id("")

    results = _results(auth_client, request_id="0804F8AC")
    assert [r["entity_type"] for r in results] == ["Payment"]


def test_cada_registro_trae_nombre_del_usuario_y_etiquetas_legibles(auth_client, varied_logs, org_admin_user):
    entry = _results(auth_client, entity_type="Customer")[0]

    assert entry["user_name"] == org_admin_user.full_name or entry["user_email"] == org_admin_user.email
    assert entry["action_label"] == "Actualización"


def test_sin_permiso_de_auditoria_no_se_puede_consultar(api_client, organization, make_user):
    from rest_framework_simplejwt.tokens import RefreshToken

    user = make_user(organization, "sinpermiso@test.com")
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {RefreshToken.for_user(user).access_token}")

    assert api_client.get(reverse("audit-log-list")).status_code == status.HTTP_403_FORBIDDEN
    assert api_client.get(reverse("audit-log-export")).status_code == status.HTTP_403_FORBIDDEN


def test_opciones_de_filtro_solo_de_la_propia_empresa(auth_client, varied_logs, other_organization):
    log_action(action=AuditAction.CREATE, entity_type="SecretoAjeno", organization=other_organization)

    body = auth_client.get(reverse("audit-log-facets")).json()

    assert body["entity_types"] == ["Customer", "Service", "User"]
    assert {u["email"] for u in body["users"]} == {"admin@motorsecuador.test", "otro@test.com"}


# --- Exportación -------------------------------------------------------------


def test_exporta_csv_filtrado_y_la_exportacion_queda_auditada(auth_client, varied_logs, org_admin_user):
    response = auth_client.get(reverse("audit-log-export"), {"action": "delete"})

    assert response.status_code == status.HTTP_200_OK
    assert response["Content-Type"].startswith("text/csv")
    assert "attachment" in response["Content-Disposition"]
    content = b"".join(response.streaming_content).decode("utf-8-sig")
    rows = list(csv.reader(io.StringIO(content)))
    assert rows[0][:4] == ["Fecha", "Usuario", "Acción", "Tipo de registro"]
    assert len(rows) == 2 and rows[1][3] == "Service"

    export = _logs(action=AuditAction.EXPORT).get()
    assert export.user == org_admin_user
    assert export.changes == {"filters": {"action": "delete"}, "rows": 1}
