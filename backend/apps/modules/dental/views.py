from rest_framework import status
from rest_framework.decorators import action
from rest_framework.filters import OrderingFilter, SearchFilter
from rest_framework.mixins import ListModelMixin, RetrieveModelMixin
from rest_framework.response import Response
from rest_framework.viewsets import GenericViewSet

from apps.audit.services import client_ip
from apps.clinical.services import UpdateClinicalProfileUseCase
from apps.modules.dental.models import DentalRecord
from apps.modules.dental.serializers import (
    ClinicalProfileSerializer,
    DentalRecordDetailSerializer,
    DentalRecordListSerializer,
    OpenDentalRecordSerializer,
)
from apps.modules.dental.services import OpenDentalRecordRequest, OpenDentalRecordUseCase, log_record_read
from core.permissions import HasPermission, ModuleActiveRequired

MODULE_CODE = "dental"
READ_PERMISSION = "dental_records:read"
WRITE_PERMISSION = "dental_records:write"


class DentalRecordViewSet(ListModelMixin, RetrieveModelMixin, GenericViewSet):
    """Expediente odontológico. La lista solo muestra datos administrativos;
    el detalle (con el perfil clínico) queda auditado cada vez que se abre."""

    queryset = DentalRecord.objects.all()
    filter_backends = [SearchFilter, OrderingFilter]
    search_fields = [
        "clinical_profile__clinical_record_number",
        "clinical_profile__customer__first_name",
        "clinical_profile__customer__last_name",
        "clinical_profile__customer__document_number",
    ]
    ordering_fields = ["opened_at", "last_visit_at", "clinical_profile__clinical_record_number"]

    def get_permissions(self):
        code = WRITE_PERMISSION if self.action in ("create", "profile") else READ_PERMISSION
        return [ModuleActiveRequired(MODULE_CODE), HasPermission(code)]

    def get_queryset(self):
        return DentalRecord.objects.select_related("clinical_profile__customer", "opened_branch")

    def get_serializer_class(self):
        return DentalRecordListSerializer if self.action == "list" else DentalRecordDetailSerializer

    def retrieve(self, request, *args, **kwargs):
        record = self.get_object()
        log_record_read(record, user=request.user, ip_address=client_ip(request))
        return Response(DentalRecordDetailSerializer(record).data)

    def create(self, request, *args, **kwargs):
        payload = OpenDentalRecordSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        branch = data.get("branch")

        record = OpenDentalRecordUseCase(
            organization=request.user.organization, actor_user=request.user
        ).execute(
            OpenDentalRecordRequest(
                customer_id=str(data["customer"]),
                branch_id=str(branch) if branch else None,
                profile=dict(data.get("profile") or {}),
            )
        )
        return Response(DentalRecordDetailSerializer(record).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["patch"])
    def profile(self, request, pk=None):
        record = self.get_object()
        payload = ClinicalProfileSerializer(record.clinical_profile, data=request.data, partial=True)
        payload.is_valid(raise_exception=True)

        UpdateClinicalProfileUseCase(organization=request.user.organization, actor_user=request.user).execute(
            record.clinical_profile, dict(payload.validated_data)
        )
        return Response(DentalRecordDetailSerializer(record).data)
