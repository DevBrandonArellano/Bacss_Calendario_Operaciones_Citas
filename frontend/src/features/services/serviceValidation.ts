import type { ServiceInput } from "@/types/service";

export type ServiceFormErrors = Partial<Record<"name" | "duration_minutes" | "price", string>>;

/** Mismas reglas que el modelo (`duration_minutes ≥ 1`, `price ≥ 0`), avisadas antes de enviar. */
export function validateServiceForm(form: Pick<ServiceInput, "name" | "duration_minutes" | "price">): ServiceFormErrors {
  const errors: ServiceFormErrors = {};
  if (!form.name.trim()) errors.name = "Escribe el nombre del servicio.";
  if (!Number.isInteger(form.duration_minutes) || form.duration_minutes < 1) {
    errors.duration_minutes = "La duración debe ser un número entero de minutos mayor que 0.";
  }
  const price = Number(form.price);
  if (form.price === "" || Number.isNaN(price) || price < 0) errors.price = "El precio debe ser 0 o mayor.";
  return errors;
}
