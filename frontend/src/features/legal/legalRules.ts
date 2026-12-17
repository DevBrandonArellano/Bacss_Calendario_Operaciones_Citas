import type { StatusTone } from "@/components/ui/StatusBadge";
import { toISODate } from "@/lib/dates";
import { LEGAL_CASE_STATUS_LABELS, type CasePriority, type CaseTask, type HearingStatus, type LegalCaseStatus } from "@/types/legal";

export const CASE_STATUS_TONE: Record<LegalCaseStatus, StatusTone> = {
  new: "info",
  in_review: "warning",
  active: "success",
  on_hold: "warning",
  closed: "neutral",
  archived: "neutral",
};

export const PRIORITY_TONE: Record<CasePriority, StatusTone> = {
  low: "neutral",
  medium: "info",
  high: "danger",
};

export const HEARING_STATUS_TONE: Record<HearingStatus, StatusTone> = {
  scheduled: "info",
  held: "success",
  postponed: "warning",
  cancelled: "neutral",
};

/** Cerrar y archivar se confirman: archivar es definitivo y cerrar saca el caso del trabajo diario. */
export function caseTransitionNeedsConfirmation(status: LegalCaseStatus): boolean {
  return status === "closed" || status === "archived";
}

export function isCaseTaskOpen(task: Pick<CaseTask, "status">): boolean {
  return task.status === "pending" || task.status === "in_progress";
}

export function isCaseTaskOverdue(task: Pick<CaseTask, "status" | "due_date">, today: string = toISODate(new Date())): boolean {
  return isCaseTaskOpen(task) && task.due_date !== null && task.due_date < today;
}

export interface NewCaseForm {
  case_number: string;
  case_type: string;
  customerId: string | null;
  lawyerId: string;
}

export type NewCaseErrors = Partial<Record<"case_number" | "case_type" | "customer" | "lawyer", string>>;

export function validateNewCase(form: NewCaseForm): NewCaseErrors {
  const errors: NewCaseErrors = {};
  if (!form.case_number.trim()) errors.case_number = "Escribe el número de caso.";
  if (!form.case_type.trim()) errors.case_type = "Escribe el tipo de caso.";
  if (!form.customerId) errors.customer = "Elige el cliente.";
  if (!form.lawyerId) errors.lawyer = "Elige el abogado responsable.";
  return errors;
}

/** `datetime-local` no lleva zona: se interpreta en la hora local del navegador y se envía en ISO (UTC). */
export function localDateTimeToIso(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** Eventos que registra el sistema (ver apps/modules/legal/services.py); los manuales se muestran tal cual. */
const SYSTEM_EVENT_LABELS: Record<string, string> = {
  case_opened: "Caso abierto",
  status_change: "Cambio de estado",
};

export function caseEventLabel(eventType: string): string {
  return SYSTEM_EVENT_LABELS[eventType] ?? eventType;
}

/** «Estado cambiado de 'in_review' a 'active'.» → «Estado cambiado de En revisión a Activo.» */
export function caseEventDescription(description: string): string {
  return description.replace(/'([a-z_]+)'/g, (match, code: string) =>
    code in LEGAL_CASE_STATUS_LABELS ? LEGAL_CASE_STATUS_LABELS[code as LegalCaseStatus] : match
  );
}
