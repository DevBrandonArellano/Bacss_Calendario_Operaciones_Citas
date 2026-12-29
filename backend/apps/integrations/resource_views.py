from __future__ import annotations

from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.filters import OrderingFilter
from rest_framework.generics import GenericAPIView
from rest_framework.mixins import (
    CreateModelMixin,
    ListModelMixin,
    RetrieveModelMixin,
    UpdateModelMixin,
)
from rest_framework.response import Response

from apps.customers.models import Customer
from apps.customers.serializers import CustomerSerializer
from apps.integrations.permissions import HasScope
from apps.integrations.views_base import PublicApiBaseViewSet
from apps.scheduling.engine import get_available_slots
from apps.scheduling.serializers import AvailabilityQuerySerializer, AvailabilitySlotSerializer
from apps.services.models import Service, ServiceStatus
from apps.services.serializers import ServiceSerializer
from core import exceptions as domain_exceptions


class CustomerPublicViewSet(
    CreateModelMixin, RetrieveModelMixin, UpdateModelMixin, ListModelMixin, PublicApiBaseViewSet
):
    serializer_class = CustomerSerializer
    filter_backends = [DjangoFilterBackend, OrderingFilter]
    filterset_fields = {"status": ["exact"], "document_number": ["exact"]}
    ordering_fields = ["last_name", "first_name", "registered_at"]
    ordering = ["last_name", "first_name"]

    def get_permissions(self):
        if self.action in ("create", "update", "partial_update"):
            return [HasScope("customers:write")]
        return [HasScope("customers:read")]

    def get_queryset(self):
        return Customer.objects.all()


class ServicePublicViewSet(ListModelMixin, PublicApiBaseViewSet):
    serializer_class = ServiceSerializer
    permission_classes = [HasScope("services:read")]
    filter_backends = [DjangoFilterBackend, OrderingFilter]
    filterset_fields = {"status": ["exact"], "category": ["exact"]}
    ordering_fields = ["name", "price"]
    ordering = ["name"]

    def get_queryset(self):
        return Service.objects.filter(status=ServiceStatus.ACTIVE)


class AvailabilityPublicView(GenericAPIView):
    permission_classes = [HasScope("availability:read")]
    authentication_classes = PublicApiBaseViewSet.authentication_classes
    throttle_classes = PublicApiBaseViewSet.throttle_classes

    def get(self, request):
        query = AvailabilityQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        data = query.validated_data

        service = Service.objects.filter(id=data["service_id"]).first()
        if service is None:
            raise domain_exceptions.NotFoundError("El servicio indicado no existe.")

        employee_id = data.get("employee_id")
        slots = get_available_slots(
            organization_id=str(request.user.organization_id),
            branch_id=str(data["branch_id"]),
            service_duration_minutes=service.duration_minutes,
            target_date=data["date"],
            employee_id=str(employee_id) if employee_id else None,
        )
        slot_dicts = [
            {"employee_id": s.employee_id, "start_time": s.start_time, "end_time": s.end_time} for s in slots
        ]
        return Response(
            {
                "service_id": str(data["service_id"]),
                "branch_id": str(data["branch_id"]),
                "date": str(data["date"]),
                "slots": AvailabilitySlotSerializer(slot_dicts, many=True).data,
            }
        )
