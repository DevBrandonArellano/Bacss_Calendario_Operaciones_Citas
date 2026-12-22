import { describe, expect, it } from "vitest";

import { caseEventDescription, caseEventLabel, caseTransitionNeedsConfirmation, isCaseTaskOverdue, localDateTimeToIso, validateNewCase } from "@/features/legal/legalRules";

describe("caseTransitionNeedsConfirmation", () => {
  it.each([
    ["closed", true],
    ["archived", true],
    ["active", false],
    ["in_review", false],
  ] as const)("%s → %s", (status, expected) => {
    expect(caseTransitionNeedsConfirmation(status)).toBe(expected);
  });
});

describe("isCaseTaskOverdue", () => {
  it.each([
    [{ status: "pending", due_date: "2026-12-16" }, true],
    [{ status: "in_progress", due_date: "2026-12-17" }, false],
    [{ status: "completed", due_date: "2026-12-01" }, false],
    [{ status: "pending", due_date: null }, false],
  ] as const)("%j → %s", (task, expected) => {
    expect(isCaseTaskOverdue(task, "2026-12-17")).toBe(expected);
  });
});

describe("validateNewCase", () => {
  it("exige número, tipo, cliente y abogado", () => {
    expect(Object.keys(validateNewCase({ case_number: " ", case_type: "", customerId: null, lawyerId: "" })).sort()).toEqual(["case_number", "case_type", "customer", "lawyer"]);
    expect(validateNewCase({ case_number: "LEG-1", case_type: "Civil", customerId: "c1", lawyerId: "e1" })).toEqual({});
  });
});

describe("localDateTimeToIso", () => {
  it("convierte una fecha local válida y rechaza vacío", () => {
    expect(localDateTimeToIso("2026-12-20T10:30")).toBe(new Date("2026-12-20T10:30").toISOString());
    expect(localDateTimeToIso("")).toBeNull();
  });
});

describe("eventos del sistema", () => {
  it("traduce el tipo y los estados de la descripción, sin tocar eventos manuales", () => {
    expect(caseEventLabel("status_change")).toBe("Cambio de estado");
    expect(caseEventLabel("Llamada")).toBe("Llamada");
    expect(caseEventDescription("Estado cambiado de 'in_review' a 'active'.")).toBe("Estado cambiado de En revisión a Activo.");
    expect(caseEventDescription("Dijo 'hola'")).toBe("Dijo 'hola'");
  });
});
