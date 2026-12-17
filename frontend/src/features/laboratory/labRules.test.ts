import { describe, expect, it } from "vitest";

import { labNextStep, validatePatient, validateTestRows } from "@/features/laboratory/labRules";
import type { LabProcessStatus } from "@/types/laboratory";

describe("labNextStep", () => {
  it.each([
    ["ordered", "transition"],
    ["sample_pending", "collect_sample"],
    ["sample_taken", "transition"],
    ["processing", "record_result"],
    ["result_available", "validate"],
    ["validated", "transition"],
    ["delivered", "done"],
  ] as [LabProcessStatus, string][])("%s → %s", (status, kind) => {
    expect(labNextStep(status).kind).toBe(kind);
  });

  it("validar exige el permiso de resultados clínicos", () => {
    expect(labNextStep("result_available")).toMatchObject({ permission: "lab_results:write" });
  });
});

describe("validateTestRows", () => {
  it("ignora filas vacías y recorta", () => {
    expect(validateTestRows([{ test_code: " GLU ", test_name: "Glucosa" }, { test_code: "", test_name: "" }])).toEqual({
      tests: [{ test_code: "GLU", test_name: "Glucosa" }],
      error: null,
    });
  });

  it.each([
    [[{ test_code: "", test_name: "" }], "Agrega al menos una prueba."],
    [[{ test_code: "GLU", test_name: "" }], "Cada prueba necesita código y nombre."],
    [
      [
        { test_code: "glu", test_name: "Glucosa" },
        { test_code: "GLU", test_name: "Glucosa 2" },
      ],
      "Hay pruebas repetidas en el pedido.",
    ],
  ])("%j → %s", (rows, error) => {
    expect(validateTestRows(rows).error).toBe(error);
  });
});

describe("validatePatient", () => {
  const base = { customer: null, first_name: "Elena", last_name: "Ramírez", document_number: "", birth_date: null, sex: "" as const, medical_notes: "" };

  it("exige nombre y apellido y no acepta nacimiento futuro", () => {
    expect(validatePatient(base, "2026-12-17")).toEqual({});
    expect(Object.keys(validatePatient({ ...base, first_name: " ", last_name: "", birth_date: "2027-01-01" }, "2026-12-17")).sort()).toEqual([
      "birth_date",
      "first_name",
      "last_name",
    ]);
  });
});
