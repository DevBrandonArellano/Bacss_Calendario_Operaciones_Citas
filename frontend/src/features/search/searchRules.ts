import { STATUS_LABELS } from "@/types/appointment";
import { DOCUMENT_OWNER_TYPE_LABELS } from "@/types/document";
import { LEGAL_CASE_STATUS_LABELS } from "@/types/legal";
import type { SearchResult } from "@/types/search";
import { ORDER_STATUS_LABELS } from "@/types/store";

const DETAIL_LABELS: Partial<Record<SearchResult["type"], Record<string, string>>> = {
  appointment: STATUS_LABELS,
  order: ORDER_STATUS_LABELS,
  legal_case: LEGAL_CASE_STATUS_LABELS,
  document: DOCUMENT_OWNER_TYPE_LABELS,
};

/** El backend manda códigos («confirmed», «work_order»): se muestran traducidos, nunca en crudo. */
export function searchResultDetail(result: SearchResult): string {
  return DETAIL_LABELS[result.type]?.[result.detail] ?? result.detail;
}
