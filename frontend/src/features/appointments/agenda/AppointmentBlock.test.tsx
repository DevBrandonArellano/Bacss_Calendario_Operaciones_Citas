import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AppointmentBlock } from "@/features/appointments/agenda/AppointmentBlock";
import type { Appointment } from "@/types/appointment";

const appointment: Appointment = {
  id: "a1",
  branch: "b1",
  branch_name: "Matriz",
  customer: "c1",
  customer_name: "Carlos Andrade",
  service: "s1",
  service_name: "Cambio de aceite",
  employee: "e1",
  employee_name: "Luis Mecánico",
  appointment_date: "2026-12-21",
  start_time: "09:00:00",
  end_time: "09:30:00",
  duration_minutes: 30,
  status: "confirmed",
  notes: "",
  price: "25.00",
  payment_status: "pending",
  booking_channel: "internal",
};

function renderBlock(height: number) {
  render(
    <AppointmentBlock
      block={{ appointment, top: 0, height, lane: 0, lanes: 1 }}
      selected={false}
      showEmployee={false}
      onSelect={vi.fn()}
    />
  );
  return screen.getByRole("button");
}

const normalize = (text: string) => text.replace(/\s+/g, " ").trim();

// Regresión WCAG 2.5.3 (nombre en la etiqueta): el aria-label reemplazaba el texto visible
// por otro distinto («09:00 a 09:30…» frente a «09:00 – 09:30»), y quien usa control por voz
// no podía activar el bloque diciendo lo que ve.
describe("AppointmentBlock", () => {
  it.each([
    ["una línea", 24],
    ["dos líneas", 48],
    ["tres líneas", 80],
  ])("en un bloque de %s el nombre accesible empieza por el texto visible", (_size, height) => {
    const button = renderBlock(height);
    const visible = normalize(
      Array.from(button.querySelectorAll(":scope > span:not(.sr-only)"))
        .map((span) => span.textContent ?? "")
        .join("")
    );

    expect(button).not.toHaveAttribute("aria-label");
    expect(normalize(button.textContent ?? "")).toContain(visible);
  });

  it("aunque el bloque sea pequeño, anuncia servicio, profesional, hora de fin y estado", () => {
    const button = renderBlock(24);

    expect(button).toHaveAccessibleName(/09:00 Carlos Andrade/);
    expect(button).toHaveAccessibleName(/hasta 09:30/);
    expect(button).toHaveAccessibleName(/Cambio de aceite/);
    expect(button).toHaveAccessibleName(/con Luis Mecánico/);
    expect(button).toHaveAccessibleName(/Confirmada/);
  });
});
