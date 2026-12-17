import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/api/client";
import { SearchPage } from "@/features/search/SearchPage";
import { renderWithApp } from "@/test-support/renderWithApp";

vi.mock("@/api/client", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  ApiError: class ApiError extends Error {},
}));

const RESULTS = [
  { type: "customer", id: "c1", label: "Rosa Salinas", detail: "0102030405" },
  { type: "appointment", id: "a1", label: "Cita 2026-12-21 · Rosa Salinas", detail: "confirmed", date: "2026-12-21" },
  { type: "legal_case", id: "lc1", label: "LEG-0001 · Civil", detail: "new" },
];

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(apiClient.get).mockResolvedValue({ data: { results: RESULTS } });
});

describe("SearchPage", () => {
  it("busca y muestra resultados agrupados por tipo, con enlaces y estados traducidos", async () => {
    renderWithApp(<SearchPage />, { route: "/buscar" });

    fireEvent.change(screen.getByLabelText("Texto a buscar"), { target: { value: " Rosa " } });
    fireEvent.click(screen.getByRole("button", { name: "Buscar" }));

    const clients = await screen.findByRole("region", { name: "Cliente" });
    expect(within(clients).getByRole("link", { name: "Rosa Salinas" })).toHaveAttribute("href", "/clientes/c1/historial");
    const appointments = screen.getByRole("region", { name: "Cita" });
    expect(within(appointments).getByRole("link")).toHaveAttribute("href", "/citas?view=day&date=2026-12-21&appointment=a1");
    expect(within(appointments).getByText("Confirmada")).toBeInTheDocument();
    expect(screen.getByText("3 resultados para «Rosa»")).toBeInTheDocument();
    expect(apiClient.get).toHaveBeenCalledWith("/search/", { params: { q: "Rosa" } });
  });

  it("busca al llegar con ?q= en la URL", async () => {
    renderWithApp(<SearchPage />, { route: "/buscar?q=Rosa" });

    expect(await screen.findByText("LEG-0001 · Civil")).toBeInTheDocument();
    expect(screen.getByLabelText("Texto a buscar")).toHaveValue("Rosa");
  });

  it("no consulta con menos de 2 caracteres y lo explica", async () => {
    renderWithApp(<SearchPage />, { route: "/buscar" });

    fireEvent.change(screen.getByLabelText("Texto a buscar"), { target: { value: "a" } });
    fireEvent.click(screen.getByRole("button", { name: "Buscar" }));

    expect(await screen.findByText("Escribe al menos 2 caracteres.")).toBeInTheDocument();
    expect(apiClient.get).not.toHaveBeenCalled();
  });

  it("muestra un mensaje cuando no hay resultados", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: { results: [] } });
    renderWithApp(<SearchPage />, { route: "/buscar?q=nada" });

    await waitFor(() => expect(screen.getByText("No se encontraron resultados.")).toBeInTheDocument());
  });
});
