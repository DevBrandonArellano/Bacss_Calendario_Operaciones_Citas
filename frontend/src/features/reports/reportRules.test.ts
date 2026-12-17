import { describe, expect, it } from "vitest";

import { defaultReportRange, rangeError, summarizeModuleReport, statusBars } from "@/features/reports/reportRules";

describe("defaultReportRange", () => {
  it("usa la fecha local, no UTC: a las 22:00 de Ecuador sigue siendo el mismo día", () => {
    const lateEvening = new Date(2026, 11, 17, 22, 30); // 17 dic 22:30 hora local
    expect(defaultReportRange(lateEvening)).toEqual({ dateFrom: "2026-11-17", dateTo: "2026-12-17" });
  });
});

describe("rangeError", () => {
  it.each([
    ["2026-12-01", "2026-12-31", null],
    ["2026-12-17", "2026-12-17", null],
    ["2026-12-18", "2026-12-17", "«Desde» no puede ser posterior a «Hasta»."],
    ["", "2026-12-17", "Elige las dos fechas."],
  ])("%s → %s", (from, to, expected) => {
    expect(rangeError(from, to)).toBe(expected);
  });
});

describe("statusBars", () => {
  it("traduce los estados, ordena de mayor a menor y deja el código si no hay etiqueta", () => {
    expect(statusBars({ done: 2, open: 5, weird: 1 }, { done: "Terminado", open: "Abierto" })).toEqual([
      { label: "Abierto", value: 5 },
      { label: "Terminado", value: 2 },
      { label: "weird", value: 1 },
    ]);
  });
});

describe("summarizeModuleReport", () => {
  it("taller: órdenes con desglose e ingresos", () => {
    const summary = summarizeModuleReport("moto", { work_orders: { total: 4, by_status: { received: 3, delivered: 1 } }, revenue: "120.50" });
    expect(summary).toMatchObject({ entityLabel: "Órdenes de trabajo", total: 4, revenue: "120.50", closed: null });
    expect(summary?.bars[0]).toEqual({ label: "Recibida", value: 3 });
  });

  it("legal: casos y cerrados; sin permiso financiero no hay ingresos", () => {
    const summary = summarizeModuleReport("legal", { cases: { total: 2, by_status: {} }, closed_count: 1 });
    expect(summary).toMatchObject({ entityLabel: "Casos", total: 2, revenue: null, closed: 1 });
  });

  it("devuelve null si la forma no se reconoce (no rompe la pantalla)", () => {
    expect(summarizeModuleReport("otro", { x: 1 })).toBeNull();
  });
});
