import type { BarChartDatum } from "@/features/reports/SimpleBarChart";
import { addDays, toISODate } from "@/lib/dates";
import { LAB_PROCESS_STATUS_LABELS } from "@/types/laboratory";
import { LEGAL_CASE_STATUS_LABELS } from "@/types/legal";
import { WORK_ORDER_STATUS_LABELS } from "@/types/moto";
import { ORDER_STATUS_LABELS } from "@/types/store";

export const DEFAULT_REPORT_DAYS = 30;

export const MODULE_LABELS: Record<string, string> = {
  moto: "Taller de motos",
  laboratory: "Laboratorio clínico",
  store: "Tienda / lanzamientos",
  legal: "Legal",
  dental: "Odontología",
};

/** Últimos 30 días en fecha LOCAL (`toISOString` usaba UTC y adelantaba un día por la noche). */
export function defaultReportRange(now: Date = new Date()): { dateFrom: string; dateTo: string } {
  return { dateFrom: toISODate(addDays(now, -DEFAULT_REPORT_DAYS)), dateTo: toISODate(now) };
}

export function rangeError(dateFrom: string, dateTo: string): string | null {
  if (!dateFrom || !dateTo) return "Elige las dos fechas.";
  // Fechas ISO (AAAA-MM-DD): el orden lexicográfico coincide con el cronológico.
  if (dateFrom > dateTo) return "«Desde» no puede ser posterior a «Hasta».";
  return null;
}

export function statusBars(byStatus: Record<string, number>, labels: Record<string, string>): BarChartDatum[] {
  return Object.entries(byStatus)
    .map(([code, value]) => ({ label: labels[code] ?? code, value }))
    .sort((a, b) => b.value - a.value);
}

interface ModuleShape {
  key: string;
  entityLabel: string;
  labels: Record<string, string>;
}

// Debe reflejar los `_<módulo>_report` de backend/apps/reports/services.py.
const MODULE_SHAPES: Record<string, ModuleShape> = {
  moto: { key: "work_orders", entityLabel: "Órdenes de trabajo", labels: WORK_ORDER_STATUS_LABELS },
  laboratory: { key: "lab_tests", entityLabel: "Exámenes", labels: LAB_PROCESS_STATUS_LABELS },
  store: { key: "orders", entityLabel: "Pedidos", labels: ORDER_STATUS_LABELS },
  legal: { key: "cases", entityLabel: "Casos", labels: LEGAL_CASE_STATUS_LABELS },
};

/** Módulos con reporte propio en el backend; los demás (p. ej. Odontología en el MVP) no se listan. */
export function hasModuleReport(code: string): boolean {
  return code in MODULE_SHAPES;
}

export interface ModuleReportSummary {
  entityLabel: string;
  total: number;
  bars: BarChartDatum[];
  /** Solo con permiso `reports:financial`. */
  revenue: string | null;
  closed: number | null;
}

interface CountBlock {
  total: number;
  by_status: Record<string, number>;
}

function isCountBlock(value: unknown): value is CountBlock {
  return typeof value === "object" && value !== null && typeof (value as CountBlock).total === "number" && typeof (value as CountBlock).by_status === "object";
}

export function summarizeModuleReport(code: string, report: Record<string, unknown>): ModuleReportSummary | null {
  const shape = MODULE_SHAPES[code];
  const block = shape ? report[shape.key] : undefined;
  if (!shape || !isCountBlock(block)) return null;
  return {
    entityLabel: shape.entityLabel,
    total: block.total,
    bars: statusBars(block.by_status, shape.labels),
    revenue: report.revenue == null ? null : String(report.revenue),
    closed: typeof report.closed_count === "number" ? report.closed_count : null,
  };
}
