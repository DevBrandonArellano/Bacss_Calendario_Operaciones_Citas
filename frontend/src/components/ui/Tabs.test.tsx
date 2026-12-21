import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import { TabPanel, Tabs } from "@/components/ui/Tabs";

const TABS = [
  { id: "summary", label: "Resumen" },
  { id: "history", label: "Antecedentes" },
  { id: "docs", label: "Documentos" },
];

function Harness() {
  const [active, setActive] = useState("summary");
  return (
    <>
      <Tabs idPrefix="t" label="Ficha" tabs={TABS} active={active} onChange={setActive} />
      <TabPanel idPrefix="t" tabId={active}>
        Contenido de {active}
      </TabPanel>
    </>
  );
}

describe("Tabs", () => {
  it("marca la pestaña activa y asocia el panel", () => {
    render(<Harness />);

    const summary = screen.getByRole("tab", { name: "Resumen" });
    expect(summary).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveAccessibleName("Resumen");
  });

  it("solo la pestaña activa entra en el orden de tabulación", () => {
    render(<Harness />);

    expect(screen.getByRole("tab", { name: "Resumen" })).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("tab", { name: "Antecedentes" })).toHaveAttribute("tabindex", "-1");
  });

  it("se recorre con las flechas, Inicio y Fin", () => {
    render(<Harness />);
    const summary = screen.getByRole("tab", { name: "Resumen" });

    fireEvent.keyDown(summary, { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Antecedentes" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Antecedentes" })).toHaveFocus();

    fireEvent.keyDown(screen.getByRole("tab", { name: "Antecedentes" }), { key: "End" });
    expect(screen.getByRole("tab", { name: "Documentos" })).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(screen.getByRole("tab", { name: "Documentos" }), { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Resumen" })).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(screen.getByRole("tab", { name: "Resumen" }), { key: "ArrowLeft" });
    expect(screen.getByRole("tab", { name: "Documentos" })).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(screen.getByRole("tab", { name: "Documentos" }), { key: "Home" });
    expect(screen.getByRole("tab", { name: "Resumen" })).toHaveAttribute("aria-selected", "true");
  });

  it("cambia de pestaña con clic", () => {
    render(<Harness />);

    fireEvent.click(screen.getByRole("tab", { name: "Documentos" }));

    expect(screen.getByText("Contenido de docs")).toBeInTheDocument();
  });
});
