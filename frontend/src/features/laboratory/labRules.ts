import type { StatusTone } from "@/components/ui/StatusBadge";
import type { LabProcessStatus, LabTestSpec, PatientInput } from "@/types/laboratory";

export const LAB_STATUS_TONE: Record<LabProcessStatus, StatusTone> = {
  ordered: "neutral",
  sample_pending: "warning",
  sample_taken: "info",
  processing: "info",
  result_available: "warning",
  validated: "success",
  delivered: "neutral",
};

/**
 * Siguiente paso de una prueba y quién puede darlo. Refleja el flujo del backend
 * (apps/modules/laboratory): la validación exige `lab_results:write` (acción auditada).
 */
export type LabNextStep =
  | { kind: "transition"; to: LabProcessStatus; label: string; permission: "laboratory:write" }
  | { kind: "collect_sample"; label: string; permission: "laboratory:write" }
  | { kind: "record_result"; label: string; permission: "laboratory:write" }
  | { kind: "validate"; label: string; permission: "lab_results:write" }
  | { kind: "done" };

export function labNextStep(status: LabProcessStatus): LabNextStep {
  switch (status) {
    case "ordered":
      return { kind: "transition", to: "sample_pending", label: "Marcar esperando toma de muestra", permission: "laboratory:write" };
    case "sample_pending":
      return { kind: "collect_sample", label: "Registrar muestra", permission: "laboratory:write" };
    case "sample_taken":
      return { kind: "transition", to: "processing", label: "Iniciar procesamiento", permission: "laboratory:write" };
    case "processing":
      return { kind: "record_result", label: "Registrar resultado", permission: "laboratory:write" };
    case "result_available":
      return { kind: "validate", label: "Validar resultado", permission: "lab_results:write" };
    case "validated":
      return { kind: "transition", to: "delivered", label: "Marcar como entregado", permission: "laboratory:write" };
    case "delivered":
      return { kind: "done" };
  }
}

/** Filas de pruebas del pedido: se ignoran las vacías; una fila a medias es un error. */
export function validateTestRows(rows: LabTestSpec[]): { tests: LabTestSpec[]; error: string | null } {
  const tests = rows.map((row) => ({ test_code: row.test_code.trim(), test_name: row.test_name.trim() })).filter((row) => row.test_code || row.test_name);
  if (tests.some((row) => !row.test_code || !row.test_name)) return { tests, error: "Cada prueba necesita código y nombre." };
  if (tests.length === 0) return { tests, error: "Agrega al menos una prueba." };
  const codes = tests.map((row) => row.test_code.toUpperCase());
  if (new Set(codes).size !== codes.length) return { tests, error: "Hay pruebas repetidas en el pedido." };
  return { tests, error: null };
}

export type PatientErrors = Partial<Record<"first_name" | "last_name" | "birth_date", string>>;

export function validatePatient(form: PatientInput, today: string): PatientErrors {
  const errors: PatientErrors = {};
  if (!form.first_name.trim()) errors.first_name = "Escribe el nombre.";
  if (!form.last_name.trim()) errors.last_name = "Escribe el apellido.";
  if (form.birth_date && form.birth_date > today) errors.birth_date = "La fecha de nacimiento no puede ser futura.";
  return errors;
}
