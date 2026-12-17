from rest_framework import serializers

from apps.audit.models import AuditLog


class AuditLogSerializer(serializers.ModelSerializer):
    user_name = serializers.SerializerMethodField()
    user_email = serializers.SerializerMethodField()
    action_label = serializers.CharField(source="get_action_display", read_only=True)

    class Meta:
        model = AuditLog
        fields = [
            "id",
            "user",
            "user_name",
            "user_email",
            "action",
            "action_label",
            "entity_type",
            "entity_id",
            "entity_label",
            "changes",
            "ip_address",
            "correlation_id",
            "created_at",
        ]
        read_only_fields = fields

    def get_user_name(self, obj: AuditLog) -> str:
        return obj.user.full_name if obj.user else ""

    def get_user_email(self, obj: AuditLog) -> str:
        return obj.user.email if obj.user else ""
