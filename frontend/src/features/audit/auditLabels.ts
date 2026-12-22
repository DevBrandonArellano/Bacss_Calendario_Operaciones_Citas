import type { StatusTone } from "@/components/ui/StatusBadge";
import type { AuditActionCode } from "@/types/audit";

const ENTITY_TYPE_LABELS: Record<string, string> = {
  Appointment: "Cita",
  AuditLog: "Auditoría",
  AvailabilityBlock: "Bloqueo de agenda",
  Branch: "Sucursal",
  CaseTask: "Tarea del caso",
  Customer: "Cliente",
  Document: "Documento",
  Employee: "Profesional",
  Hearing: "Audiencia",
  Inventory: "Inventario",
  LabOrder: "Pedido de laboratorio",
  LabResult: "Resultado de laboratorio",
  LabTest: "Prueba de laboratorio",
  LegalCase: "Caso legal",
  Motorcycle: "Moto",
  Order: "Pedido de tienda",
  Organization: "Empresa",
  Patient: "Paciente",
  Payment: "Pago",
  Product: "Producto",
  ProductLaunch: "Lanzamiento",
  ProductVariant: "Variante de producto",
  Sample: "Muestra",
  Schedule: "Horario",
  Service: "Servicio",
  User: "Usuario",
  WorkOrder: "Orden de trabajo",
};

const FIELD_LABELS: Record<string, string> = {
  address: "Dirección",
  branch: "Sucursal",
  brand: "Marca",
  category: "Categoría",
  customer: "Cliente",
  date: "Fecha",
  day_of_week: "Día",
  description: "Descripción",
  document_number: "Documento",
  duration_minutes: "Duración (min)",
  email: "Correo",
  employee: "Profesional",
  end_time: "Hora de fin",
  filters: "Filtros",
  first_name: "Nombre",
  is_active: "Activo",
  last_name: "Apellido",
  model: "Modelo",
  name: "Nombre",
  notes: "Notas",
  password_reset: "Contraseña restablecida",
  phone: "Teléfono",
  plate: "Placa",
  price: "Precio",
  reason: "Motivo",
  roles: "Roles",
  rows: "Filas exportadas",
  sku: "SKU",
  start_time: "Hora de inicio",
  status: "Estado",
  stock: "Stock",
  timezone: "Zona horaria",
  title: "Título",
};

export const ACTION_TONE: Record<AuditActionCode, StatusTone> = {
  login: "neutral",
  logout: "neutral",
  login_failed: "danger",
  create: "success",
  read: "neutral",
  update: "info",
  delete: "danger",
  download: "neutral",
  permission_change: "warning",
  export: "warning",
};

export function entityTypeLabel(entityType: string): string {
  return ENTITY_TYPE_LABELS[entityType] ?? entityType;
}

function fieldLabel(field: string): string {
  return FIELD_LABELS[field] ?? field;
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "(vacío)";
  if (typeof value === "boolean") return value ? "Sí" : "No";
  if (Array.isArray(value)) return value.length ? value.map(formatValue).join(", ") : "(vacío)";
  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .map(([key, inner]) => `${key}=${formatValue(inner)}`)
      .join(", ");
  }
  return String(value);
}

function isTransition(value: unknown): value is { from?: unknown; to?: unknown } {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  return keys.length > 0 && keys.every((key) => key === "from" || key === "to");
}

/** Cada cambio en una línea legible: «Teléfono: 0991 → 0992». */
export function describeChanges(changes: Record<string, unknown>): string[] {
  return Object.entries(changes).map(([field, value]) => {
    const label = fieldLabel(field);
    if (!isTransition(value)) return `${label}: ${formatValue(value)}`;
    if (!("from" in value)) return `${label}: ${formatValue(value.to)}`;
    return `${label}: ${formatValue(value.from)} → ${formatValue(value.to)}`;
  });
}
