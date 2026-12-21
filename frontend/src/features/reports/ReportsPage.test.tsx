import { fireEvent, screen, waitFor } from "@testing-library/react";
import type { AxiosRequestConfig } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/api/client";
import { ReportsPage } from "@/features/reports/ReportsPage";
import { renderWithApp } from "@/test-support/renderWithApp";

vi.mock("@/api/client", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  ApiError: class ApiError extends Error {},
}));

const REPORT = {
  date_from: "2026-01-01",
  date_to: "2026-01-31",
  appointments: { total: 10, by_status: { completed: 8, cancelled: 2 } },
  cancellations: { cancelled: 2, no_show: 0, rate: 0.2 },
  productivity: [{ employee_id: "e1", employee_name: "Luis Pérez", completed: 8 }],
  revenue: { total: "1250.00" },
};

function mockApi() {
  vi.mocked(apiClient.get).mockImplementation((url: string) => {
    if (url === "/reports/summary/") return Promise.resolve({ data: REPORT });
    if (url === "/reports/modules/moto/") return Promise.resolve({ data: { work_orders: { total: 3, by_status: { in_repair: 3 } } } });
    return Promise.reject(new Error(`URL inesperada ${url}`));
  });
}

function summaryParams() {
  return vi.mocked(apiClient.get).mock.calls.filter(([url]) => url === "/reports/summary/").map(([, c]) => (c as AxiosRequestConfig).params);
}

describe("ReportsPage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockApi();
  });

  it("muestra indicadores, citas por estado traducidas, productividad e ingresos con moneda", async () => {
    renderWithApp(<ReportsPage />, { currency: "USD" });

    expect(await screen.findByText("Citas totales")).toBeInTheDocument();
    expect(screen.getByText("20%")).toBeInTheDocument();
    expect(screen.getByText("Completada")).toBeInTheDocument();
    expect(screen.getByText("Luis Pérez")).toBeInTheDocument();
    expect(screen.getByText(/1[.,]250[.,]00/)).toBeInTheDocument();
  });

  it("no consulta con un rango invertido y explica el error", async () => {
    renderWithApp(<ReportsPage />);
    await screen.findByText("Citas totales");

    fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-12-31" } });
    fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-12-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar" }));

    expect(await screen.findByText("«Desde» no puede ser posterior a «Hasta».")).toBeInTheDocument();
    expect(summaryParams()).toHaveLength(1);
  });

  it("«Aplicar» consulta el nuevo rango", async () => {
    renderWithApp(<ReportsPage />);
    await screen.findByText("Citas totales");

    fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-01-01" } });
    fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-01-31" } });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar" }));

    await waitFor(() => expect(summaryParams()[1]).toEqual({ date_from: "2026-01-01", date_to: "2026-01-31" }));
  });

  it("muestra el reporte del módulo como resumen y barras por estado", async () => {
    renderWithApp(<ReportsPage />, { activeModules: ["moto"] });
    await screen.findByText("Citas totales");

    fireEvent.click(screen.getByRole("button", { name: "Taller de motos" }));

    expect(await screen.findByText("Órdenes de trabajo")).toBeInTheDocument();
    expect(screen.getByText("En reparación")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Taller de motos" })).toHaveAttribute("aria-pressed", "true");
  });

  it("no lista módulos sin reporte propio, como Odontología en el MVP", async () => {
    renderWithApp(<ReportsPage />, { activeModules: ["moto", "dental"] });
    await screen.findByText("Citas totales");

    expect(screen.getByRole("button", { name: "Taller de motos" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /dental|Odontología/ })).not.toBeInTheDocument();
  });

  it("sin módulos activos no muestra la sección de módulos", async () => {
    renderWithApp(<ReportsPage />);
    await screen.findByText("Citas totales");

    expect(screen.queryByRole("heading", { name: "Reportes por módulo" })).not.toBeInTheDocument();
  });
});
