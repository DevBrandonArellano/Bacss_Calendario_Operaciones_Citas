import { describe, expect, it } from "vitest";

import {
  blockScopeLabel,
  employeesWithoutSchedule,
  ownerFromKey,
  ownerKey,
  schedulesByWeekday,
  schedulesOf,
  shortTime,
  toApiTime,
} from "@/features/scheduling/schedulingRules";
import type { Branch } from "@/types/branch";
import type { AvailabilityBlock, Schedule } from "@/types/schedule";
import type { Employee } from "@/types/service";

function schedule(overrides: Partial<Schedule>): Schedule {
  return { id: "s", branch: null, employee: null, weekday: 0, start_time: "09:00:00", end_time: "17:00:00", is_break: false, ...overrides };
}

function employee(id: string, overrides: Partial<Employee> = {}): Employee {
  return {
    id,
    user: null,
    branch: "b1",
    first_name: id,
    last_name: "",
    full_name: `Prof ${id}`,
    specialty: "",
    is_active: true,
    services: [],
    ...overrides,
  };
}

const BRANCHES: Branch[] = [{ id: "b1", name: "Norte", address: "", phone: "", timezone_override: "", is_active: true }];

describe("ownerKey / ownerFromKey", () => {
  it("ida y vuelta para sucursal y profesional", () => {
    expect(ownerFromKey(ownerKey({ kind: "branch", id: "b1" }))).toEqual({ kind: "branch", id: "b1" });
    expect(ownerFromKey(ownerKey({ kind: "employee", id: "e1" }))).toEqual({ kind: "employee", id: "e1" });
  });

  it("clave desconocida o vacía → null", () => {
    expect(ownerFromKey("")).toBeNull();
    expect(ownerFromKey("otro:1")).toBeNull();
    expect(ownerFromKey("branch:")).toBeNull();
  });
});

describe("schedulesOf", () => {
  const rows = [
    schedule({ id: "branch-only", branch: "b1" }),
    schedule({ id: "emp", employee: "e1", branch: "b1" }),
    schedule({ id: "other-emp", employee: "e2" }),
  ];

  it("sucursal: solo los tramos de la sucursal sin profesional", () => {
    expect(schedulesOf(rows, { kind: "branch", id: "b1" }).map((s) => s.id)).toEqual(["branch-only"]);
  });

  it("profesional: solo sus propios tramos", () => {
    expect(schedulesOf(rows, { kind: "employee", id: "e1" }).map((s) => s.id)).toEqual(["emp"]);
  });
});

describe("schedulesByWeekday", () => {
  it("agrupa en 7 días (lunes=0) ordenados por hora, laborales antes que descansos", () => {
    const grouped = schedulesByWeekday([
      schedule({ id: "tarde", weekday: 0, start_time: "14:00:00", end_time: "18:00:00" }),
      schedule({ id: "almuerzo", weekday: 0, start_time: "13:00:00", end_time: "14:00:00", is_break: true }),
      schedule({ id: "mañana", weekday: 0, start_time: "09:00:00", end_time: "13:00:00" }),
      schedule({ id: "domingo", weekday: 6 }),
    ]);

    expect(grouped).toHaveLength(7);
    expect(grouped[0].working.map((s) => s.id)).toEqual(["mañana", "tarde"]);
    expect(grouped[0].breaks.map((s) => s.id)).toEqual(["almuerzo"]);
    expect(grouped[3]).toEqual({ weekday: 3, label: "Jueves", working: [], breaks: [] });
    expect(grouped[6].working.map((s) => s.id)).toEqual(["domingo"]);
  });
});

describe("employeesWithoutSchedule", () => {
  it("lista los profesionales activos sin ningún tramo laboral propio", () => {
    const rows = [
      schedule({ employee: "e1" }),
      schedule({ employee: "e2", is_break: true }),
      schedule({ branch: "b1" }),
    ];
    const result = employeesWithoutSchedule(rows, [
      employee("e1"),
      employee("e2"),
      employee("e3"),
      employee("e4", { is_active: false }),
    ]);

    expect(result.map((e) => e.id)).toEqual(["e2", "e3"]);
  });
});

describe("tiempos", () => {
  it("shortTime recorta segundos", () => {
    expect(shortTime("09:30:00")).toBe("09:30");
    expect(shortTime("09:30")).toBe("09:30");
  });

  it("toApiTime acepta HH:MM del input", () => {
    expect(toApiTime("08:05")).toBe("08:05");
  });
});

describe("blockScopeLabel", () => {
  const block: AvailabilityBlock = {
    id: "k",
    employee: null,
    branch: null,
    date: "2026-12-25",
    start_time: "00:00:00",
    end_time: "23:59:00",
    reason: "holiday",
    notes: "",
  };

  it("toda la empresa, sucursal o profesional por nombre", () => {
    expect(blockScopeLabel(block, BRANCHES, [])).toBe("Toda la empresa");
    expect(blockScopeLabel({ ...block, branch: "b1" }, BRANCHES, [])).toBe("Sucursal Norte");
    expect(blockScopeLabel({ ...block, employee: "e1" }, BRANCHES, [employee("e1")])).toBe("Prof e1");
  });

  it("referencia desconocida no muestra un identificador", () => {
    expect(blockScopeLabel({ ...block, employee: "zz" }, BRANCHES, [])).toBe("Profesional no disponible");
  });
});
