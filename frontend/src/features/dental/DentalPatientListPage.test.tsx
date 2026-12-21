import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/api/client";
import { DentalPatientListPage } from "@/features/dental/DentalPatientListPage";
import { renderWithApp } from "@/test-support/renderWithApp";

vi.mock("@/api/client", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  ApiError: class ApiError extends Error {},
}));

const RECORD = {
  id: "r1",
  customer: "c1",
  customer_name: "Lucía Mora",
  document_number: "1710203040",
  birth_date: "1990-05-10",
  clinical_record_number: "000001",
  opened_at: "2026-12-01T15:00:00Z",
  opened_branch: null,
  opened_branch_name: null,
  last_visit_at: null,
  archive_status: "active",
};

function page(results: unknown[]) {
  return { data: { count: results.length, next: null, previous: null, results } };
}

beforeEach(() => vi.resetAllMocks());

describe("DentalPatientListPage", () => {
  it("lista los expedientes con HC, cédula y estado, enlazando a la ficha", async () => {
    vi.mocked(apiClient.get).mockResolvedValue(page([RECORD]));
    renderWithApp(<DentalPatientListPage />, { permissions: ["dental_records:read"] });

    const link = await screen.findByRole("link", { name: "Ver ficha de Lucía Mora" });
    expect(link).toHaveAttribute("href", "/odontologia/pacientes/r1");
    const row = link.closest("tr") as HTMLElement;
    expect(within(row).getByText("000001")).toBeInTheDocument();
    expect(within(row).getByText("1710203040")).toBeInTheDocument();
    expect(within(row).getByText("Activo")).toBeInTheDocument();
  });

  it("solo quien puede escribir ve «Abrir expediente»", async () => {
    vi.mocked(apiClient.get).mockResolvedValue(page([RECORD]));
    renderWithApp(<DentalPatientListPage />, { permissions: ["dental_records:read"] });

    await screen.findByText("Lucía Mora");
    expect(screen.queryByRole("link", { name: /Abrir expediente/ })).not.toBeInTheDocument();
  });

  it("con permiso de escritura muestra la acción de abrir", async () => {
    vi.mocked(apiClient.get).mockResolvedValue(page([]));
    renderWithApp(<DentalPatientListPage />, { permissions: ["dental_records:read", "dental_records:write"] });

    expect(await screen.findByText("Todavía no hay expedientes abiertos.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Abrir expediente/ })).toHaveAttribute("href", "/odontologia/pacientes/nuevo");
  });
});
