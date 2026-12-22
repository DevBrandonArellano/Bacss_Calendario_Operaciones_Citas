/**
 * Permiso de escritura que exige el backend para adjuntar documentos o tareas a cada tipo de
 * registro. Debe reflejar `OWNER_TYPE_PERMISSIONS` de backend/core/owner_access.py.
 */
export const OWNER_WRITE_PERMISSION = {
  customer: "customers:write",
  appointment: "appointments:write",
  case: "legal:write",
  work_order: "moto:write",
  patient: "laboratory:write",
  order: "store:write",
  dental_record: "dental_images:write",
} as const;

export type OwnerType = keyof typeof OWNER_WRITE_PERMISSION;
