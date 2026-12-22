"""Módulo Odontología (Fase 17). Ver la especificación de la Fase 17.0.

El expediente pertenece a la empresa, no a una sede: así la historia sigue
al paciente cuando se activen varias sedes (Fase 16). `opened_branch` es
solo informativa.
"""

from __future__ import annotations

from django.db import models

from core.models import TenantAwareModel, TimeStampedModel


class ArchiveStatus(models.TextChoices):
    ACTIVE = "active", "Activo"
    # Sin atenciones por más de 5 años (AM 00115-2021, por verificar). Nunca se borra.
    PASSIVE = "passive", "Pasivo"


class DentalRecord(TenantAwareModel, TimeStampedModel):
    clinical_profile = models.OneToOneField(
        "clinical.ClinicalProfile", on_delete=models.PROTECT, related_name="dental_record"
    )
    opened_at = models.DateTimeField(auto_now_add=True)
    opened_by = models.ForeignKey(
        "users.User", on_delete=models.SET_NULL, related_name="+", null=True, blank=True
    )
    opened_branch = models.ForeignKey(
        "branches.Branch", on_delete=models.SET_NULL, related_name="+", null=True, blank=True
    )
    last_visit_at = models.DateTimeField(null=True, blank=True)
    archive_status = models.CharField(
        max_length=10, choices=ArchiveStatus.choices, default=ArchiveStatus.ACTIVE
    )

    class Meta:
        ordering = ["-opened_at"]
        indexes = [models.Index(fields=["organization", "archive_status"])]

    def __str__(self) -> str:
        return f"Expediente {self.clinical_profile.clinical_record_number}"
