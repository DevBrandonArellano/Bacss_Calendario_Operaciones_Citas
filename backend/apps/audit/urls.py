from django.urls import path

from apps.audit.views import AuditLogExportView, AuditLogFacetsView, AuditLogListView

urlpatterns = [
    path("", AuditLogListView.as_view(), name="audit-log-list"),
    path("filters/", AuditLogFacetsView.as_view(), name="audit-log-facets"),
    path("export/", AuditLogExportView.as_view(), name="audit-log-export"),
]
