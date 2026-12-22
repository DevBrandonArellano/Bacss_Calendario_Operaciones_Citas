import type { StatusTone } from "@/components/ui/StatusBadge";
import type { MotorcycleInput, WorkOrderStatus } from "@/types/moto";

export const WORK_ORDER_STATUS_TONE: Record<WorkOrderStatus, StatusTone> = {
  received: "neutral",
  diagnosis: "info",
  awaiting_authorization: "warning",
  in_repair: "info",
  awaiting_part: "warning",
  finished: "success",
  delivered: "neutral",
};

export const MIN_MOTORCYCLE_YEAR = 1900;

export type MotorcycleErrors = Partial<Record<"customer" | "plate" | "brand" | "model" | "year" | "mileage", string>>;

/** Validación del formulario de moto; `currentYear` admite el modelo del año siguiente. */
export function validateMotorcycle(form: Partial<MotorcycleInput>, currentYear: number = new Date().getFullYear()): MotorcycleErrors {
  const errors: MotorcycleErrors = {};
  if (!form.customer) errors.customer = "Elige el dueño de la moto.";
  if (!form.plate?.trim()) errors.plate = "Escribe la placa.";
  if (!form.brand?.trim()) errors.brand = "Escribe la marca.";
  if (!form.model?.trim()) errors.model = "Escribe el modelo.";
  if (form.year != null && (form.year < MIN_MOTORCYCLE_YEAR || form.year > currentYear + 1)) {
    errors.year = `El año debe estar entre ${MIN_MOTORCYCLE_YEAR} y ${currentYear + 1}.`;
  }
  if (form.mileage != null && (form.mileage < 0 || !Number.isInteger(form.mileage))) {
    errors.mileage = "El kilometraje debe ser un número entero, 0 o mayor.";
  }
  return errors;
}

/** Placa normalizada: sin espacios sobrantes y en mayúsculas (así se busca y se imprime). */
export function normalizePlate(plate: string): string {
  return plate.trim().toUpperCase();
}

export interface HistoryEntryForm {
  service_date: string;
  mileage: string;
  service_description: string;
  diagnosis: string;
  cost: string;
}

export type HistoryEntryErrors = Partial<Record<"service_date" | "mileage" | "service_description" | "cost", string>>;

/** Entrada de historial: fecha no futura (`today` en ISO local), km entero ≥ 0, costo ≥ 0. */
export function validateHistoryEntry(form: HistoryEntryForm, today: string): HistoryEntryErrors {
  const errors: HistoryEntryErrors = {};
  if (!form.service_date) errors.service_date = "Elige la fecha del servicio.";
  else if (form.service_date > today) errors.service_date = "La fecha no puede ser futura.";
  const mileage = Number(form.mileage);
  if (form.mileage === "" || !Number.isInteger(mileage) || mileage < 0) errors.mileage = "Escribe el kilometraje (entero, 0 o mayor).";
  if (!form.service_description.trim()) errors.service_description = "Describe qué se hizo.";
  if (form.cost !== "" && !(Number(form.cost) >= 0)) errors.cost = "El costo no puede ser negativo.";
  return errors;
}
