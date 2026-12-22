import { apiClient } from "@/api/client";
import type { Paginated } from "@/types/api";
import type { AuditFacets, AuditFilters, AuditLogEntry } from "@/types/audit";

/** Quita filtros vacíos para que la URL y el CSV exportado reflejen solo lo aplicado. */
export function cleanFilters(filters: AuditFilters): AuditFilters {
  return Object.fromEntries(Object.entries(filters).filter(([, value]) => value)) as AuditFilters;
}

export async function listAuditLogs(filters: AuditFilters, page: number): Promise<Paginated<AuditLogEntry>> {
  const response = await apiClient.get<Paginated<AuditLogEntry>>("/audit-logs/", {
    params: { ...cleanFilters(filters), page },
  });
  return response.data;
}

export async function getAuditFacets(): Promise<AuditFacets> {
  const response = await apiClient.get<AuditFacets>("/audit-logs/filters/");
  return response.data;
}

export async function exportAuditLogs(filters: AuditFilters): Promise<void> {
  const response = await apiClient.get("/audit-logs/export/", { params: cleanFilters(filters), responseType: "blob" });
  const url = window.URL.createObjectURL(response.data as Blob);
  const link = window.document.createElement("a");
  link.href = url;
  link.download = `auditoria-${new Date().toISOString().slice(0, 10)}.csv`;
  window.document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}
