import { apiClient } from "@/api/client";
import { MAX_PAGE_SIZE, fetchAllPages, type AllPagesResult } from "@/lib/pagination";
import type { Paginated } from "@/types/api";
import type { AvailabilityBlock, AvailabilityBlockInput, Schedule, ScheduleInput } from "@/types/schedule";

export async function listSchedules(page: number): Promise<Paginated<Schedule>> {
  const response = await apiClient.get<Paginated<Schedule>>("/schedules/", {
    params: { page, page_size: MAX_PAGE_SIZE },
  });
  return response.data;
}

export async function listAllSchedules(): Promise<AllPagesResult<Schedule>> {
  return fetchAllPages(listSchedules);
}

export async function createSchedule(payload: ScheduleInput): Promise<Schedule> {
  const response = await apiClient.post<Schedule>("/schedules/", payload);
  return response.data;
}

export async function updateSchedule(id: string, payload: Partial<ScheduleInput>): Promise<Schedule> {
  const response = await apiClient.patch<Schedule>(`/schedules/${id}/`, payload);
  return response.data;
}

export async function deleteSchedule(id: string): Promise<void> {
  await apiClient.delete(`/schedules/${id}/`);
}

export interface BlockListParams {
  /** Fecha mínima (YYYY-MM-DD): la pantalla muestra solo bloqueos de hoy en adelante. */
  dateFrom: string;
}

export async function listAllBlocks({ dateFrom }: BlockListParams): Promise<AllPagesResult<AvailabilityBlock>> {
  return fetchAllPages(async (page) => {
    const response = await apiClient.get<Paginated<AvailabilityBlock>>("/availability-blocks/", {
      params: { page, page_size: MAX_PAGE_SIZE, date__gte: dateFrom },
    });
    return response.data;
  });
}

export async function createBlock(payload: AvailabilityBlockInput): Promise<AvailabilityBlock> {
  const response = await apiClient.post<AvailabilityBlock>("/availability-blocks/", payload);
  return response.data;
}

export async function deleteBlock(id: string): Promise<void> {
  await apiClient.delete(`/availability-blocks/${id}/`);
}
