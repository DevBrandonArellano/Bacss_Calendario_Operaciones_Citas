from __future__ import annotations

from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.decorators import action
from rest_framework.filters import OrderingFilter
from rest_framework.mixins import CreateModelMixin, ListModelMixin, RetrieveModelMixin
from rest_framework.response import Response

from apps.appointments.models import Appointment, AppointmentStatus, BookingChannel
from apps.appointments.serializers import (
    AppointmentSerializer,
    CancelAppointmentSerializer,
    CreateAppointmentSerializer,
)
from apps.appointments.services import (
    CreateAppointmentRequest,
    CreateAppointmentUseCase,
    TransitionAppointmentUseCase,
)
from apps.integrations.idempotency import IdempotentCreateMixin
from apps.integrations.permissions import HasScope
from apps.integrations.views_base import PublicApiBaseViewSet


class AppointmentPublicViewSet(
    IdempotentCreateMixin, CreateModelMixin, RetrieveModelMixin, ListModelMixin, PublicApiBaseViewSet
):
    """`/api/public/v1/appointments/` (docs/public-api.md).

    Reutiliza `CreateAppointmentUseCase`/`TransitionAppointmentUseCase` sin
    modificarlos: la protección anti doble-reserva (locking pesimista +
    `ExclusionConstraint` de Postgres, ver `apps/appointments/services.py`)
    aplica igual aquí que en la API interna, porque es el mismo motor.

    Importante: esta clase NO sobreescribe `create()`. Lo hace
    `IdempotentCreateMixin`, que delega en `perform_idempotent_create()`
    (ver el docstring de ese mixin) — sobreescribir `create()` aquí
    desactivaría la idempotencia en silencio para el recurso con más
    riesgo de doble reserva bajo reintentos de red.
    """

    serializer_class = AppointmentSerializer
    filter_backends = [DjangoFilterBackend, OrderingFilter]
    filterset_fields = {
        "status": ["exact"],
        "customer": ["exact"],
        "appointment_date": ["exact", "gte", "lte"],
    }
    ordering_fields = ["appointment_date", "start_time"]
    ordering = ["appointment_date", "start_time"]

    def get_permissions(self):
        if self.action in ("create", "cancel"):
            return [HasScope("appointments:write")]
        return [HasScope("appointments:read")]

    def get_queryset(self):
        return Appointment.objects.all()

    def perform_idempotent_create(self, request, *args, **kwargs):
        payload = CreateAppointmentSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data

        # El tenant SIEMPRE viene de la credencial autenticada
        # (`request.user` es un `PublicApiPrincipal`, nunca del body).
        use_case = CreateAppointmentUseCase(organization=request.user.organization)
        appointment = use_case.execute(
            CreateAppointmentRequest(
                customer_id=str(data["customer_id"]),
                service_id=str(data["service_id"]),
                employee_id=str(data["employee_id"]),
                branch_id=str(data["branch_id"]),
                appointment_date=data["appointment_date"],
                start_time=data["start_time"],
                notes=data.get("notes", ""),
                # Forzado a "api", nunca al valor que envíe el tercero: el
                # canal de reserva es metadata de auditoría/reporting, no
                # una decisión del cliente de la API pública.
                booking_channel=BookingChannel.API,
                requires_confirmation=data.get("requires_confirmation", False),
            )
        )
        return Response(AppointmentSerializer(appointment).data, status=201)

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        appointment = self.get_object()
        payload = CancelAppointmentSerializer(data=request.data)
        payload.is_valid(raise_exception=True)

        # `actor_user=None`: la credencial pública no es un `apps.users.User`
        # (no se le puede asignar la FK `AuditLog.user`, que sí es
        # nullable). La cancelación queda igualmente auditada en
        # `TransitionAppointmentUseCase._audit()`, solo que sin usuario
        # humano asociado.
        use_case = TransitionAppointmentUseCase(actor_user=None)
        use_case.transition(
            appointment, AppointmentStatus.CANCELLED, reason=payload.validated_data.get("reason", "")
        )
        return Response(AppointmentSerializer(appointment).data)
