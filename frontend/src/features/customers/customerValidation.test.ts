import { describe, expect, it } from "vitest";

import { validateCustomerForm } from "@/features/customers/customerValidation";

const VALID = { first_name: "Ana", last_name: "Pérez", email: "", birth_date: null };
const TODAY = "2026-12-17";

describe("validateCustomerForm", () => {
  it("email y fecha de nacimiento son opcionales", () => {
    expect(validateCustomerForm(VALID, TODAY)).toEqual({});
  });

  it("nombre y apellido obligatorios", () => {
    expect(Object.keys(validateCustomerForm({ ...VALID, first_name: " ", last_name: "" }, TODAY)).sort()).toEqual(["first_name", "last_name"]);
  });

  it("email con forma inválida", () => {
    expect(validateCustomerForm({ ...VALID, email: "ana.gmail.com" }, TODAY).email).toBeDefined();
    expect(validateCustomerForm({ ...VALID, email: "ana@gmail" }, TODAY).email).toBeDefined();
    expect(validateCustomerForm({ ...VALID, email: "ana@gmail.com" }, TODAY)).toEqual({});
  });

  it("valor límite de fecha de nacimiento: hoy sí, mañana no", () => {
    expect(validateCustomerForm({ ...VALID, birth_date: TODAY }, TODAY)).toEqual({});
    expect(validateCustomerForm({ ...VALID, birth_date: "2026-12-18" }, TODAY).birth_date).toBeDefined();
  });
});
