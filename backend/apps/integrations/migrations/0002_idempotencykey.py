# NOTA: escrita a mano, NO generada por `makemigrations`.
#
# En este entorno `python manage.py makemigrations` (incluso en --dry-run)
# se queda colgado intentando abrir una conexion real a PostgreSQL
# (no hay Postgres/Docker disponibles aqui, ver docs/roadmap.md). El campo
# orden sigue el patron real ya usado por otros modelos `TenantAwareModel,
# TimeStampedModel` del proyecto (ver apps/documents/migrations/0001_initial.py,
# modelo Document): created_at, updated_at, id, campos propios no
# relacionales en orden de declaracion, luego el FK `organization`.
#
# Pendiente antes de mergear: correr
# `python manage.py makemigrations integrations --check` contra Postgres
# real para confirmar que el autodetector no genera una migracion adicional
# (es decir, que este archivo coincide con el estado real del modelo).

import uuid

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("organizations", "0001_initial"),
        ("integrations", "0001_initial"),
    ]

    operations = [
        migrations.CreateModel(
            name="IdempotencyKey",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("credential_label", models.CharField(max_length=64)),
                ("key", models.CharField(max_length=255)),
                ("endpoint", models.CharField(max_length=255)),
                ("response_status", models.PositiveSmallIntegerField()),
                ("response_body", models.JSONField(default=dict)),
                (
                    "organization",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="%(class)s_set",
                        to="organizations.organization",
                    ),
                ),
            ],
            options={
                "abstract": False,
            },
        ),
        migrations.AddIndex(
            model_name="idempotencykey",
            index=models.Index(fields=["created_at"], name="integrations_idem_created_idx"),
        ),
        migrations.AddConstraint(
            model_name="idempotencykey",
            constraint=models.UniqueConstraint(
                fields=("organization", "credential_label", "key", "endpoint"),
                name="unique_idempotency_key_per_credential_endpoint",
            ),
        ),
    ]
