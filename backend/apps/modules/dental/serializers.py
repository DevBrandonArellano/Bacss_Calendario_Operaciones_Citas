from rest_framework import serializers

from apps.clinical.models import EDITABLE_PROFILE_FIELDS, ClinicalProfile
from apps.modules.dental.models import DentalRecord


class ClinicalProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = ClinicalProfile
        fields = list(EDITABLE_PROFILE_FIELDS)


class _RecordIdentitySerializer(serializers.ModelSerializer):
    """Datos administrativos del expediente: nada clínico."""

    customer = serializers.UUIDField(source="clinical_profile.customer_id", read_only=True)
    customer_name = serializers.CharField(source="clinical_profile.customer.full_name", read_only=True)
    document_number = serializers.CharField(
        source="clinical_profile.customer.document_number", read_only=True
    )
    birth_date = serializers.DateField(source="clinical_profile.customer.birth_date", read_only=True)
    clinical_record_number = serializers.CharField(
        source="clinical_profile.clinical_record_number", read_only=True
    )
    opened_branch_name = serializers.CharField(source="opened_branch.name", read_only=True, default=None)

    class Meta:
        model = DentalRecord
        fields = [
            "id",
            "customer",
            "customer_name",
            "document_number",
            "birth_date",
            "clinical_record_number",
            "opened_at",
            "opened_branch",
            "opened_branch_name",
            "last_visit_at",
            "archive_status",
        ]
        read_only_fields = fields


class DentalRecordListSerializer(_RecordIdentitySerializer):
    pass


class DentalRecordDetailSerializer(_RecordIdentitySerializer):
    profile = ClinicalProfileSerializer(source="clinical_profile", read_only=True)

    class Meta(_RecordIdentitySerializer.Meta):
        fields = [*_RecordIdentitySerializer.Meta.fields, "profile"]
        read_only_fields = fields


class OpenDentalRecordSerializer(serializers.Serializer):
    """Entrada de la apertura. `organization` nunca se lee del body."""

    customer = serializers.UUIDField()
    branch = serializers.UUIDField(required=False, allow_null=True)
    profile = ClinicalProfileSerializer(required=False)
