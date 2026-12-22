import { apiClient } from "@/api/client";
import type { Paginated } from "@/types/api";
import type { ClinicalProfile, DentalRecord, DentalRecordSummary } from "@/types/dental";

const BASE = "/modules/dental/records/";

export async function listDentalRecords(params: { page?: number; search?: string } = {}): Promise<Paginated<DentalRecordSummary>> {
  const response = await apiClient.get<Paginated<DentalRecordSummary>>(BASE, { params });
  return response.data;
}

/** Abrir el detalle queda auditado en el backend (lectura de datos de salud). */
export async function getDentalRecord(id: string): Promise<DentalRecord> {
  const response = await apiClient.get<DentalRecord>(`${BASE}${id}/`);
  return response.data;
}

export async function openDentalRecord(payload: { customer: string; profile: Partial<ClinicalProfile> }): Promise<DentalRecord> {
  const response = await apiClient.post<DentalRecord>(BASE, payload);
  return response.data;
}

export async function updateClinicalProfile(id: string, profile: Partial<ClinicalProfile>): Promise<DentalRecord> {
  const response = await apiClient.patch<DentalRecord>(`${BASE}${id}/profile/`, profile);
  return response.data;
}
