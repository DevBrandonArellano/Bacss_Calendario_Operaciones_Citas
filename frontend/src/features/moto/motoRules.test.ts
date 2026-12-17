import { describe, expect, it } from "vitest";

import { normalizePlate, validateHistoryEntry, validateMotorcycle } from "@/features/moto/motoRules";

const valid = { customer: "c1", plate: "ABC-123", brand: "Yamaha", model: "FZ", year: 2020, mileage: 1000 };

describe("validateMotorcycle", () => {
  it("acepta una moto completa", () => {
    expect(validateMotorcycle(valid, 2026)).toEqual({});
  });

  it("exige dueño, placa, marca y modelo", () => {
    expect(Object.keys(validateMotorcycle({ plate: " " }, 2026)).sort()).toEqual(["brand", "customer", "model", "plate"]);
  });

  it.each([
    [1899, true],
    [1900, false],
    [2027, false],
    [2028, true],
    [null, false],
  ])("año %s → error %s", (year, hasError) => {
    expect(Boolean(validateMotorcycle({ ...valid, year }, 2026).year)).toBe(hasError);
  });

  it.each([
    [-1, true],
    [0, false],
    [10.5, true],
  ])("kilometraje %s → error %s", (mileage, hasError) => {
    expect(Boolean(validateMotorcycle({ ...valid, mileage }, 2026).mileage)).toBe(hasError);
  });
});

it("normaliza la placa", () => {
  expect(normalizePlate("  abc-123 ")).toBe("ABC-123");
});

describe("validateHistoryEntry", () => {
  const entry = { service_date: "2026-12-17", mileage: "5000", service_description: "Cambio de aceite", diagnosis: "", cost: "" };

  it("acepta una entrada válida con costo vacío", () => {
    expect(validateHistoryEntry(entry, "2026-12-17")).toEqual({});
  });

  it("rechaza fecha futura, km vacío o negativo, descripción en blanco y costo negativo", () => {
    expect(validateHistoryEntry({ ...entry, service_date: "2026-12-18" }, "2026-12-17").service_date).toBeTruthy();
    expect(validateHistoryEntry({ ...entry, mileage: "" }, "2026-12-17").mileage).toBeTruthy();
    expect(validateHistoryEntry({ ...entry, mileage: "-5" }, "2026-12-17").mileage).toBeTruthy();
    expect(validateHistoryEntry({ ...entry, service_description: "  " }, "2026-12-17").service_description).toBeTruthy();
    expect(validateHistoryEntry({ ...entry, cost: "-1" }, "2026-12-17").cost).toBeTruthy();
  });
});
