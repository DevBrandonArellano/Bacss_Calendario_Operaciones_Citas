import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ErrorBoundary } from "@/components/ErrorBoundary";

let shouldThrow = true;

function Fragile() {
  if (shouldThrow) throw new Error("TypeError: cannot read properties of undefined");
  return <p>Pantalla cargada</p>;
}

describe("ErrorBoundary", () => {
  afterEach(() => {
    shouldThrow = true;
    vi.restoreAllMocks();
  });

  it("muestra un aviso entendible en vez de dejar la pantalla en blanco, sin texto técnico", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <ErrorBoundary>
        <Fragile />
      </ErrorBoundary>
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Esta pantalla tuvo un problema");
    expect(screen.queryByText(/TypeError/)).not.toBeInTheDocument();
  });

  it("Reintentar vuelve a montar la pantalla", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    function Harness() {
      const [, force] = useState(0);
      return (
        <ErrorBoundary>
          <Fragile />
          <button onClick={() => force((n) => n + 1)}>noop</button>
        </ErrorBoundary>
      );
    }
    render(<Harness />);

    shouldThrow = false;
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(screen.getByText("Pantalla cargada")).toBeInTheDocument();
  });
});
