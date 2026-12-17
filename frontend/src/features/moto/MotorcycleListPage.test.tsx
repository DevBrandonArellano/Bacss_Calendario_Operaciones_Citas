import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/api/client";
import { MotorcycleListPage } from "@/features/moto/MotorcycleListPage";
import { renderWithApp } from "@/test-support/renderWithApp";

vi.mock("@/api/client", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  ApiError: class ApiError extends Error {},
}));

const MOTO = {
  id: "m1",
  customer: "c1",
  customer_name: "Carlos Andrade",
  plate: "ABC-123",
  brand: "Yamaha",
  model: "FZ",
  year: 2020,
  color: "",
  vin: "",
  engine_number: "",
  mileage: 12500,
  purchase_date: null,
  notes: "",
};

function page(results: unknown[]) {
  return { data: { count: results.length, next: null, previous: null, results } };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(apiClient.get).mockResolvedValue(page([MOTO]));
});

describe("MotorcycleListPage", () => {
  it("muestra placa, dueño, kilometraje y acciones según permiso", async () => {
    renderWithApp(<MotorcycleListPage />, { permissions: ["moto:read", "moto:write"] });

    const row = (await screen.findByText("ABC-123")).closest("tr") as HTMLElement;
    expect(within(row).getByText("Carlos Andrade")).toBeInTheDocument();
    expect(within(row).getByText(/12.500 km/)).toBeInTheDocument();
    expect(within(row).getByRole("link", { name: "Historial de ABC-123" })).toHaveAttribute("href", "/motos/m1/historial");
    expect(within(row).getByRole("link", { name: "Editar ABC-123" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Nueva moto/ })).toBeInTheDocument();
  });

  it("busca en el servidor por placa, marca, modelo o dueño", async () => {
    renderWithApp(<MotorcycleListPage />, { permissions: ["moto:read"] });
    await screen.findByText("ABC-123");

    fireEvent.change(screen.getByLabelText("Buscar"), { target: { value: "yamaha" } });

    await waitFor(
      () => expect(apiClient.get).toHaveBeenLastCalledWith("/modules/moto/motorcycles/", { params: { page: 1, search: "yamaha" } }),
      { timeout: 2000 }
    );
  });

  it("solo lectura: sin crear ni editar", async () => {
    renderWithApp(<MotorcycleListPage />, { permissions: ["moto:read"] });

    await screen.findByText("ABC-123");
    expect(screen.queryByRole("link", { name: /Nueva moto/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Editar ABC-123" })).not.toBeInTheDocument();
  });

  it("muestra un mensaje cuando no hay motos", async () => {
    vi.mocked(apiClient.get).mockResolvedValue(page([]));
    renderWithApp(<MotorcycleListPage />, { permissions: ["moto:read"] });

    expect(await screen.findByText("No hay motos registradas todavía.")).toBeInTheDocument();
  });
});
