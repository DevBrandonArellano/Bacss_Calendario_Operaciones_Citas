import { describe, expect, it } from "vitest";

import { ageInYears, changedProfileFields, isMinor } from "@/features/dental/dentalRules";
import { EMPTY_CLINICAL_PROFILE } from "@/types/dental";

describe("ageInYears", () => {
  it("cuenta años cumplidos (valores límite alrededor del cumpleaños)", () => {
    expect(ageInYears("2008-12-21", "2026-12-20")).toBe(17);
    expect(ageInYears("2008-12-21", "2026-12-21")).toBe(18);
    expect(ageInYears("2008-12-21", "2026-12-22")).toBe(18);
  });

  it("sin fecha de nacimiento no hay edad", () => {
    expect(ageInYears(null, "2026-12-21")).toBeNull();
  });
});

describe("isMinor", () => {
  it("es menor hasta el día antes de cumplir 18", () => {
    expect(isMinor("2008-12-21", "2026-12-20")).toBe(true);
    expect(isMinor("2008-12-21", "2026-12-21")).toBe(false);
    expect(isMinor(null, "2026-12-21")).toBe(false);
  });
});

describe("changedProfileFields", () => {
  it("devuelve solo los campos modificados, sin espacios sobrantes", () => {
    const before = { ...EMPTY_CLINICAL_PROFILE, allergies: "Látex" };
    const after = { ...before, allergies: "Látex ", current_medication: " Ibuprofeno " };

    expect(changedProfileFields(before, after)).toEqual({ current_medication: "Ibuprofeno" });
  });

  it("sin cambios devuelve un objeto vacío", () => {
    expect(changedProfileFields(EMPTY_CLINICAL_PROFILE, { ...EMPTY_CLINICAL_PROFILE })).toEqual({});
  });
});
