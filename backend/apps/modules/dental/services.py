"""Casos de uso del módulo Odontología.

Solo depende del core (clientes, sedes, perfil clínico, auditoría), nunca de
otros módulos sectoriales (test_architecture.py lo verifica).
"""

from __future__ import annotations

from dataclasses import dataclass, field

from django.db import transaction

from apps.audit.models import AuditAction
from apps.audit.services import log_action
from apps.branches.models import Branch
from apps.clinical.models import ClinicalProfile
from apps.clinical.services import CreateClinicalProfileUseCase, UpdateClinicalProfileUseCase
from apps.customers.models import Customer
from apps.modules.dental.models import DentalRecord
from core import exceptions as domain_exceptions
from core.context import tenant_scope
from core.error_codes import ErrorCode

ENTITY_TYPE = "DentalRecord"


@dataclass(frozen=True)
class OpenDentalRecordRequest:
    customer_id: str
    branch_id: str | None = None
    profile: dict = field(default_factory=dict)


class OpenDentalRecordUseCase:
    """Abre el expediente dental de un paciente, creando su perfil clínico si aún no existe."""

    def __init__(self, *, organization, actor_user=None):
        self.organization = organization
        self.actor_user = actor_user

    def execute(self, request: OpenDentalRecordRequest) -> DentalRecord:
        with tenant_scope(self.organization.id), transaction.atomic():
            return self._execute(request)

    def _execute(self, request: OpenDentalRecordRequest) -> DentalRecord:
        customer = Customer.objects.filter(id=request.customer_id).first()
        if customer is None:
            raise domain_exceptions.NotFoundError("El paciente indicado no existe.")
        if DentalRecord.objects.filter(clinical_profile__customer=customer).exists():
            raise domain_exceptions.ConflictError(
                "Este paciente ya tiene un expediente odontológico.", code=ErrorCode.DUPLICATE_RECORD
            )

        branch = self._resolve_branch(request.branch_id)
        profile = self._get_or_create_profile(customer, request.profile)
        record = DentalRecord.objects.create(
            organization=self.organization,
            clinical_profile=profile,
            opened_by=self.actor_user,
            opened_branch=branch,
        )
        log_action(
            action=AuditAction.CREATE,
            entity_type=ENTITY_TYPE,
            entity_id=str(record.id),
            entity_label=f"HC {profile.clinical_record_number} · {customer.full_name}",
            organization=self.organization,
            user=self.actor_user,
        )
        return record

    def _resolve_branch(self, branch_id: str | None) -> Branch | None:
        if branch_id:
            branch = Branch.objects.filter(id=branch_id).first()
            if branch is None:
                raise domain_exceptions.NotFoundError("La sede indicada no existe.")
            return branch
        # Sin sede indicada: con una sola sede activa se usa esa (consultorio individual).
        active_branches = list(Branch.objects.filter(is_active=True)[:2])
        return active_branches[0] if len(active_branches) == 1 else None

    def _get_or_create_profile(self, customer: Customer, profile_data: dict) -> ClinicalProfile:
        existing = ClinicalProfile.objects.filter(customer=customer).first()
        if existing is None:
            return CreateClinicalProfileUseCase(
                organization=self.organization, actor_user=self.actor_user
            ).execute(customer_id=str(customer.id), data=profile_data)
        if profile_data:
            UpdateClinicalProfileUseCase(organization=self.organization, actor_user=self.actor_user).execute(
                existing, profile_data
            )
        return existing


def log_record_read(record: DentalRecord, *, user, ip_address: str | None = None) -> None:
    """Toda apertura de un expediente queda auditada (AM 5216, LOPDP: acceso a datos de salud)."""

    log_action(
        action=AuditAction.READ,
        entity_type=ENTITY_TYPE,
        entity_id=str(record.id),
        entity_label=f"HC {record.clinical_profile.clinical_record_number}",
        organization=record.organization,
        user=user,
        ip_address=ip_address,
    )
