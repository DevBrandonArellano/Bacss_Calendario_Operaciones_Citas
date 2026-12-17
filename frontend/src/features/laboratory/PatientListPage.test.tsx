import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/api/client";
import { PatientListPage } from "@/features/laboratory/PatientListPage";
import { renderWithApp } from "@/test-support/renderWithApp";

vi.mock("@/api/client", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  ApiError: class ApiError extends Error {},
}));

const PATIENT = {
  id: "1",
  customer: null,
  customer_name: null,
  first_name: "Elena",
  last_name: "Ramírez",
  document_number: "0102030405",
  birth_date: "1990-01-01",
  sex: "female",
  medical_notes: "",
};

function page(results: unknown[]) {
  return { data: { count: results.length, next: null, previous: null, results } };
}

beforeEach(() => vi.resetAllMocks());

describe("PatientListPage", () => {
  it("muestra los pacientes con datos legibles y la acción de editar si hay permiso", async () => {
    vi.mocked(apiClient.get).mockResolvedValue(page([PATIENT]));
    renderWithApp(<PatientListPage />, { permissions: ["laboratory:read", "laboratory:write"] });

    const row = (await screen.findByText("Elena Ramírez")).closest("tr") as HTMLElement;
    expect(within(row).getByText("Femenino")).toBeInTheDocument();
    expect(within(row).getByRole("link", { name: "Editar Elena Ramírez" })).toBeInTheDocument();
  });

  it("solo lectura: sin crear ni editar", async () => {
    vi.mocked(apiClient.get).mockResolvedValue(page([PATIENT]));
    renderWithApp(<PatientListPage />, { permissions: ["laboratory:read"] });

    await screen.findByText("Elena Ramírez");
    expect(screen.queryByRole("link", { name: /Nuevo paciente/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Editar/ })).not.toBeInTheDocument();
  });

  it("muestra un mensaje cuando no hay pacientes", async () => {
    vi.mocked(apiClient.get).mockResolvedValue(page([]));
    renderWithApp(<PatientListPage />, { permissions: ["laboratory:read"] });

    expect(await screen.findByText("No hay pacientes registrados todavía.")).toBeInTheDocument();
  });
});
