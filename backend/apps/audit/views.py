import json

from django.http import StreamingHttpResponse
from django.utils import timezone
from rest_framework.generics import ListAPIView
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit import export
from apps.audit.models import AuditAction, AuditLog
from apps.audit.serializers import AuditLogSerializer
from apps.audit.services import applied_filters, audit_facets, client_ip, filter_audit_logs, log_action
from core.permissions import HasPermission


def _visible_logs(request):
    # AuditLog.objects ya filtra por la organización del contexto actual
    # (apps/audit/models.py, AuditLogManager): nunca se ve auditoría de otra empresa.
    return filter_audit_logs(AuditLog.objects.select_related("user"), request.query_params)


class AuditLogListView(ListAPIView):
    serializer_class = AuditLogSerializer
    permission_classes = [HasPermission("audit:read")]
    filter_backends: list = []  # el filtrado lo hace `filter_audit_logs` (validado y documentado)

    def get_queryset(self):
        return _visible_logs(self.request)


class AuditLogFacetsView(APIView):
    permission_classes = [HasPermission("audit:read")]

    def get(self, request):
        return Response(audit_facets(AuditLog.objects.all()))


class AuditLogExportView(APIView):
    """CSV de la auditoría filtrada. Exportar también queda auditado (quién, cuándo, qué filtros)."""

    permission_classes = [HasPermission("audit:read")]

    def get(self, request):
        queryset = _visible_logs(request)
        rows = min(queryset.count(), export.MAX_EXPORT_ROWS)
        log_action(
            action=AuditAction.EXPORT,
            entity_type="AuditLog",
            organization=request.user.organization,
            user=request.user,
            changes={"filters": applied_filters(request.query_params), "rows": rows},
            ip_address=client_ip(request),
        )
        filename = f"auditoria-{timezone.localdate().isoformat()}.csv"
        response = StreamingHttpResponse(
            export.csv_rows(
                queryset[: export.MAX_EXPORT_ROWS],
                changes_to_text=lambda changes: json.dumps(changes, ensure_ascii=False),
            ),
            content_type="text/csv; charset=utf-8",
        )
        response["Content-Disposition"] = f'attachment; filename="{filename}"'
        return response
