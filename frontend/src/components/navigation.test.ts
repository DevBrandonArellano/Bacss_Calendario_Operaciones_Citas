import { Clock, ShieldCheck } from "lucide-react";
import { describe, expect, it } from "vitest";

import { MODULE_SECTIONS, pageTitleFor, visibleSections } from "@/components/navigation";

const SECTIONS = [
  {
    title: "Configuración",
    items: [
      { to: "/horarios", label: "Horarios", icon: Clock },
      { to: "/auditoria", label: "Auditoría", icon: ShieldCheck, permission: "audit:read" },
    ],
  },
  { title: "Solo auditoría", items: [{ to: "/x", label: "X", icon: ShieldCheck, permission: "audit:read" }] },
];

describe("visibleSections", () => {
  it("oculta las entradas sin permiso y las secciones que quedan vacías", () => {
    const sections = visibleSections(SECTIONS, () => false);

    expect(sections.map((s) => s.title)).toEqual(["Configuración"]);
    expect(sections[0].items.map((i) => i.label)).toEqual(["Horarios"]);
  });

  it("con el permiso muestra la entrada", () => {
    const sections = visibleSections(SECTIONS, (p) => p === "audit:read");

    expect(sections[0].items.map((i) => i.label)).toEqual(["Horarios", "Auditoría"]);
  });

  it("Odontología solo aparece para quien puede leer la historia clínica", () => {
    const dental = MODULE_SECTIONS.filter((m) => m.code === "dental").map((m) => m.section);

    expect(visibleSections(dental, () => false)).toEqual([]);
    expect(visibleSections(dental, (p) => p === "dental_records:read")[0].title).toBe("Odontología");
  });

  it("la pantalla de auditoría tiene título propio", () => {
    expect(pageTitleFor("/auditoria")).toBe("Auditoría");
  });
});
