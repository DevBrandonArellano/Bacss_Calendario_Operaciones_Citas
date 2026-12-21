import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/api/client";
import { DentalRecordPage } from "@/features/dental/DentalRecordPage";
import { renderWithApp } from "@/test-support/renderWithApp";
import { EMPTY_CLINICAL_PROFILE } from "@/types/dental";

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
  opened_branch: "b1",
  opened_branch_name: "Consultorio Centro",
  last_visit_at: null,
  archive_status: "active",
  profile: { ...EMPTY_CLINICAL_PROFILE, sex: "female", allergies: "Penicilina", current_medication: "Ninguna" },
};

const CLINICAL = ["dental_records:read", "dental_records:write", "dental_images:read", "dental_images:write"];
const ROUTE = { route: "/odontologia/pacientes/r1", path: "/odontologia/pacientes/:id" };

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(apiClient.get).mockImplementation(async (url: string) => {
    if (url === "/modules/dental/records/r1/") return { data: RECORD };
    return { data: { count: 0, next: null, previous: null, results: [] } };
  });
});

describe("DentalRecordPage", () => {
  it("muestra la cabecera con HC y cédula, y las alergias destacadas", async () => {
    renderWithApp(<DentalRecordPage />, { ...ROUTE, permissions: CLINICAL });

    expect(await screen.findByRole("heading", { name: "Lucía Mora" })).toBeInTheDocument();
    expect(screen.getByText(/HC 000001 · Cédula 1710203040/)).toBeInTheDocument();
    expect(screen.getByRole("note", { name: "Alergias" })).toHaveTextContent("Penicilina");
    expect(screen.getByText(/Consultorio Centro/)).toBeInTheDocument();
  });

  it("guarda en Antecedentes solo los campos cambiados", async () => {
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { ...RECORD, profile: { ...RECORD.profile, family_history: "Diabetes" } } });
    renderWithApp(<DentalRecordPage />, { ...ROUTE, permissions: CLINICAL });

    fireEvent.click(await screen.findByRole("tab", { name: "Antecedentes" }));
    fireEvent.change(screen.getByLabelText("Antecedentes familiares"), { target: { value: " Diabetes " } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar antecedentes" }));

    await waitFor(() =>
      expect(apiClient.patch).toHaveBeenCalledWith("/modules/dental/records/r1/profile/", { family_history: "Diabetes" })
    );
    expect(await screen.findByRole("status")).toHaveTextContent("Antecedentes guardados.");
  });

  it("sin cambios no llama al servidor", async () => {
    renderWithApp(<DentalRecordPage />, { ...ROUTE, permissions: CLINICAL });

    fireEvent.click(await screen.findByRole("tab", { name: "Antecedentes" }));
    fireEvent.click(screen.getByRole("button", { name: "Guardar antecedentes" }));

    expect(await screen.findByRole("status")).toHaveTextContent("No hay cambios por guardar.");
    expect(apiClient.patch).not.toHaveBeenCalled();
  });

  it("sin permiso de imágenes no aparece la pestaña Documentos", async () => {
    renderWithApp(<DentalRecordPage />, { ...ROUTE, permissions: ["dental_records:read"] });

    await screen.findByRole("heading", { name: "Lucía Mora" });
    expect(screen.queryByRole("tab", { name: "Documentos" })).not.toBeInTheDocument();
  });

  it("solo lectura: Antecedentes se muestra sin formulario", async () => {
    renderWithApp(<DentalRecordPage />, { ...ROUTE, permissions: ["dental_records:read"] });

    fireEvent.click(await screen.findByRole("tab", { name: "Antecedentes" }));

    expect(screen.queryByRole("button", { name: "Guardar antecedentes" })).not.toBeInTheDocument();
  });

  it("la pestaña Documentos lista los archivos del expediente", async () => {
    renderWithApp(<DentalRecordPage />, { ...ROUTE, permissions: CLINICAL });

    fireEvent.click(await screen.findByRole("tab", { name: "Documentos" }));

    await waitFor(() =>
      expect(apiClient.get).toHaveBeenCalledWith(
        expect.stringContaining("/documents/"),
        expect.objectContaining({ params: expect.objectContaining({ owner_type: "dental_record", owner_id: "r1" }) })
      )
    );
  });

  it("un menor de edad ve el aviso de representante legal", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: { ...RECORD, birth_date: "2015-01-01" } });
    renderWithApp(<DentalRecordPage />, { ...ROUTE, permissions: CLINICAL });

    fireEvent.click(await screen.findByRole("tab", { name: "Antecedentes" }));

    expect(screen.getByText("El paciente es menor de edad: registra a su representante legal.")).toBeInTheDocument();
  });
});
