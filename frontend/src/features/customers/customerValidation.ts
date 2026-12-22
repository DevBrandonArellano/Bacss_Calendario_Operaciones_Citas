import type { CustomerInput } from "@/types/customer";

export type CustomerFormErrors = Partial<Record<"first_name" | "last_name" | "email" | "birth_date", string>>;

// Comprobación de forma, no de existencia: el backend (EmailField) tiene la última palabra.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Avisa antes de enviar lo que el backend rechazaría. `today` en formato YYYY-MM-DD. */
export function validateCustomerForm(
  form: Pick<CustomerInput, "first_name" | "last_name" | "email" | "birth_date">,
  today: string = new Date().toISOString().slice(0, 10)
): CustomerFormErrors {
  const errors: CustomerFormErrors = {};
  if (!form.first_name.trim()) errors.first_name = "Escribe el nombre.";
  if (!form.last_name.trim()) errors.last_name = "Escribe el apellido.";
  if (form.email.trim() && !EMAIL_PATTERN.test(form.email.trim())) errors.email = "Revisa el email: falta la @ o el dominio.";
  if (form.birth_date && form.birth_date > today) errors.birth_date = "La fecha de nacimiento no puede ser futura.";
  return errors;
}
