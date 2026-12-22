import { describe, expect, it } from "vitest";

import { ACTION_TONE, describeChanges, entityTypeLabel } from "@/features/audit/auditLabels";

describe("auditLabels", () => {
  it("traduce los tipos de registro y deja el original si no lo conoce", () => {
    expect(entityTypeLabel("Customer")).toBe("Cliente");
    expect(entityTypeLabel("AvailabilityBlock")).toBe("Bloqueo de agenda");
    expect(entityTypeLabel("Desconocido")).toBe("Desconocido");
  });

  it("describe cada cambio en lenguaje claro: campo, antes y después", () => {
    expect(describeChanges({ phone: { from: "0991", to: "0992" } })).toEqual(["Teléfono: 0991 → 0992"]);
    expect(describeChanges({ first_name: { to: "María" } })).toEqual(["Nombre: María"]);
    expect(describeChanges({ is_active: { from: true, to: false } })).toEqual(["Activo: Sí → No"]);
    expect(describeChanges({ notes: { from: null, to: "x" } })).toEqual(["Notas: (vacío) → x"]);
    expect(describeChanges({ roles: { from: [], to: ["Administrador", "Recepción"] } })).toEqual([
      "Roles: (vacío) → Administrador, Recepción",
    ]);
  });

  it("describe eventos sin antes/después (inicio fallido, exportación)", () => {
    expect(describeChanges({ email: "victima@test.com" })).toEqual(["Correo: victima@test.com"]);
    expect(describeChanges({ filters: { action: "delete" }, rows: 1 })).toEqual([
      "Filtros: action=delete",
      "Filas exportadas: 1",
    ]);
    expect(describeChanges({})).toEqual([]);
  });

  it("las acciones de riesgo se distinguen visualmente", () => {
    expect(ACTION_TONE.login_failed).toBe("danger");
    expect(ACTION_TONE.delete).toBe("danger");
    expect(ACTION_TONE.permission_change).toBe("warning");
  });
});
