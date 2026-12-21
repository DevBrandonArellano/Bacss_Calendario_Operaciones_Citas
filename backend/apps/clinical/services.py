"""Casos de uso del perfil clínico.

La auditoría registra QUÉ campos cambiaron, nunca su contenido: los datos de
salud son categoría especial (LOPDP) y `AuditLog` no es un lugar para
guardarlos (docs/logging.md).
"""

from __future__ import annotations

from django.db import transaction
from django.db.models import Max

from apps.audit.models import AuditAction
from apps.audit.services import log_action
from apps.clinical.models import EDITABLE_PROFILE_FIELDS, ClinicalProfile
from apps.customers.models import Customer
from apps.organizations.models import Organization
from core import exceptions as domain_exceptions
from core.context import tenant_scope
from core.error_codes import ErrorCode

CLINICAL_REDACTED = "(dato clínico, no se registra)"
RECORD_NUMBER_DIGITS = 6


def next_clinical_record_number(organization) -> str:
    """Siguiente número de historia clínica de la empresa (secuencial, con ceros a la izquierda).

    Debe llamarse dentro de una transacción que tenga bloqueada la fila de la
    organización, para que dos altas simultáneas no obtengan el mismo número.
    """

    current = ClinicalProfile.all_objects.filter(organization=organization).aggregate(
        highest=Max("clinical_record_number")
    )["highest"]
    next_value = int(current) + 1 if current else 1
    return str(next_value).zfill(RECORD_NUMBER_DIGITS)


def _clean_profile_data(data: dict) -> dict:
    unknown = set(data) - set(EDITABLE_PROFILE_FIELDS)
    if unknown:
        raise domain_exceptions.ValidationError(
            "Hay campos del perfil clínico que no se pueden modificar.", details={"fields": sorted(unknown)}
        )
    return dict(data)


def _audit(*, action: str, profile: ClinicalProfile, fields, organization, actor_user) -> None:
    is_update = action == AuditAction.UPDATE
    change = {"from": CLINICAL_REDACTED, "to": CLINICAL_REDACTED} if is_update else {"to": CLINICAL_REDACTED}
    log_action(
        action=action,
        entity_type="ClinicalProfile",
        entity_id=str(profile.id),
        entity_label=f"HC {profile.clinical_record_number}",
        organization=organization,
        user=actor_user,
        changes={field: dict(change) for field in fields},
    )


class CreateClinicalProfileUseCase:
    def __init__(self, *, organization, actor_user=None):
        self.organization = organization
        self.actor_user = actor_user

    def execute(self, *, customer_id: str, data: dict) -> ClinicalProfile:
        with tenant_scope(self.organization.id):
            return self._execute(customer_id=customer_id, data=_clean_profile_data(data))

    def _execute(self, *, customer_id: str, data: dict) -> ClinicalProfile:
        customer = Customer.objects.filter(id=customer_id).first()
        if customer is None:
            raise domain_exceptions.NotFoundError("El paciente indicado no existe.")
        if ClinicalProfile.objects.filter(customer=customer).exists():
            raise domain_exceptions.ConflictError(
                "Este paciente ya tiene un perfil clínico.", code=ErrorCode.DUPLICATE_RECORD
            )

        with transaction.atomic():
            Organization.objects.select_for_update().get(pk=self.organization.pk)
            profile = ClinicalProfile.objects.create(
                organization=self.organization,
                customer=customer,
                clinical_record_number=next_clinical_record_number(self.organization),
                **data,
            )
            _audit(
                action=AuditAction.CREATE,
                profile=profile,
                fields=[field for field, value in data.items() if value],
                organization=self.organization,
                actor_user=self.actor_user,
            )
        return profile


class UpdateClinicalProfileUseCase:
    def __init__(self, *, organization, actor_user=None):
        self.organization = organization
        self.actor_user = actor_user

    def execute(self, profile: ClinicalProfile, changes: dict) -> ClinicalProfile:
        data = _clean_profile_data(changes)
        changed = [field for field, value in data.items() if getattr(profile, field) != value]
        if not changed:
            return profile

        with transaction.atomic():
            for field in changed:
                setattr(profile, field, data[field])
            profile.save(update_fields=[*changed, "updated_at"])
            _audit(
                action=AuditAction.UPDATE,
                profile=profile,
                fields=changed,
                organization=self.organization,
                actor_user=self.actor_user,
            )
        return profile
