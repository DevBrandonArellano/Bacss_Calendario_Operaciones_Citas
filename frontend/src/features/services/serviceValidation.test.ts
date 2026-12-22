import { describe, expect, it } from "vitest";

import { validateServiceForm } from "@/features/services/serviceValidation";

const VALID = { name: "Corte", duration_minutes: 30, price: "10.00" };

describe("validateServiceForm", () => {
  it("un servicio válido no tiene errores (precio 0 permitido)", () => {
    expect(validateServiceForm(VALID)).toEqual({});
    expect(validateServiceForm({ ...VALID, price: "0" })).toEqual({});
  });

  it("valores límite de duración: 0 y decimales no; 1 sí", () => {
    expect(validateServiceForm({ ...VALID, duration_minutes: 0 }).duration_minutes).toBeDefined();
    expect(validateServiceForm({ ...VALID, duration_minutes: 12.5 }).duration_minutes).toBeDefined();
    expect(validateServiceForm({ ...VALID, duration_minutes: 1 })).toEqual({});
  });

  it("nombre en blanco, precio vacío o negativo", () => {
    const errors = validateServiceForm({ name: "  ", duration_minutes: 30, price: "-1" });
    expect(Object.keys(errors).sort()).toEqual(["name", "price"]);
    expect(validateServiceForm({ ...VALID, price: "" }).price).toBeDefined();
  });
});
