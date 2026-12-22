from rest_framework import serializers

from apps.scheduling import services as scheduling_services
from apps.scheduling.models import AvailabilityBlock, Schedule


class ScheduleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Schedule
        fields = ["id", "branch", "employee", "weekday", "start_time", "end_time", "is_break"]
        read_only_fields = ["id"]

    def validate(self, attrs):
        # En PATCH solo llega lo que cambia: se valida contra el estado final de la fila.
        def final(field):
            if field in attrs:
                return attrs[field]
            return getattr(self.instance, field, None) if self.instance else None

        # Las reglas lanzan `core.exceptions.ValidationError`; el handler global la convierte
        # en un 400 con el mensaje concreto (un ValidationError de DRF lo volvería genérico).
        scheduling_services.ensure_schedule_has_owner(final("branch"), final("employee"))
        scheduling_services.ensure_valid_time_range(final("start_time"), final("end_time"))
        scheduling_services.ensure_no_schedule_overlap(
            branch=final("branch"),
            employee=final("employee"),
            weekday=final("weekday"),
            is_break=bool(final("is_break")),
            start_time=final("start_time"),
            end_time=final("end_time"),
            exclude_id=self.instance.pk if self.instance else None,
        )
        return attrs

    def create(self, validated_data):
        validated_data["organization"] = self.context["request"].user.organization
        return super().create(validated_data)


class AvailabilityBlockSerializer(serializers.ModelSerializer):
    class Meta:
        model = AvailabilityBlock
        fields = ["id", "employee", "branch", "date", "start_time", "end_time", "reason", "notes"]
        read_only_fields = ["id"]

    def validate(self, attrs):
        start_time = attrs.get("start_time", getattr(self.instance, "start_time", None))
        end_time = attrs.get("end_time", getattr(self.instance, "end_time", None))
        scheduling_services.ensure_valid_time_range(start_time, end_time)
        return attrs

    def create(self, validated_data):
        validated_data["organization"] = self.context["request"].user.organization
        return super().create(validated_data)


class AvailabilityQuerySerializer(serializers.Serializer):
    service_id = serializers.UUIDField()
    branch_id = serializers.UUIDField()
    date = serializers.DateField()
    employee_id = serializers.UUIDField(required=False, allow_null=True)


class AvailabilitySlotSerializer(serializers.Serializer):
    employee_id = serializers.UUIDField()
    start_time = serializers.TimeField()
    end_time = serializers.TimeField()
