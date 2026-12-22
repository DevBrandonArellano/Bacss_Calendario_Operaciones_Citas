"""Perfil clínico de una persona, compartido por los módulos de salud.

La persona es el `Customer` del core (datos administrativos que ve la
recepción); aquí vive solo lo clínico, visible únicamente con permisos
clínicos. Decisión de la Fase 17.0 (opción A): evita una tercera ficha de
la misma persona y no acopla Odontología con Laboratorio.
"""

from __future__ import annotations

from django.db import models

from core.models import TenantAwareModel, TimeStampedModel


class Sex(models.TextChoices):
    FEMALE = "female", "Femenino"
    MALE = "male", "Masculino"
    OTHER = "other", "Otro"


class ClinicalProfile(TenantAwareModel, TimeStampedModel):
    customer = models.OneToOneField(
        "customers.Customer", on_delete=models.PROTECT, related_name="clinical_profile"
    )
    # Asignado por el sistema (`next_clinical_record_number`), nunca por el cliente de la API.
    clinical_record_number = models.CharField(max_length=30)
    sex = models.CharField(max_length=10, choices=Sex.choices, blank=True)

    emergency_contact_name = models.CharField(max_length=150, blank=True)
    emergency_contact_phone = models.CharField(max_length=30, blank=True)
    emergency_contact_relationship = models.CharField(max_length=50, blank=True)

    # Representante legal: obligatorio en la práctica para menores de edad.
    legal_representative_name = models.CharField(max_length=150, blank=True)
    legal_representative_document = models.CharField(max_length=50, blank=True)
    legal_representative_relationship = models.CharField(max_length=50, blank=True)

    allergies = models.TextField(blank=True)
    current_medication = models.TextField(blank=True)
    personal_history = models.TextField(blank=True)
    family_history = models.TextField(blank=True)

    class Meta:
        ordering = ["clinical_record_number"]
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "clinical_record_number"],
                name="unique_clinical_record_number_per_org",
            )
        ]

    def __str__(self) -> str:
        return f"HC {self.clinical_record_number}"


# Campos que el usuario puede editar; `clinical_record_number` y `customer` no.
EDITABLE_PROFILE_FIELDS: tuple[str, ...] = (
    "sex",
    "emergency_contact_name",
    "emergency_contact_phone",
    "emergency_contact_relationship",
    "legal_representative_name",
    "legal_representative_document",
    "legal_representative_relationship",
    "allergies",
    "current_medication",
    "personal_history",
    "family_history",
)
