import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/api/client";
import { OpenDentalRecordPage } from "@/features/dental/OpenDentalRecordPage";
import { renderWithApp } from "@/test-support/renderWithApp";

vi.mock("@/api/client", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  ApiError: class ApiError extends Error {},
}));

const CUSTOMER = { id: "c1", first_name: "Lucía", last_name: "Mora", full_name: "Lucía Mora", document_number: "1710203040", phone: "", email: "" };

async function chooseCustomer() {
  fireEvent.change(screen.getByLabelText("Cliente"), { target: { value: "Lucía" } });
  fireEvent.click(await screen.findByRole("button", { name: /Lucía Mora/ }, { timeout: 2000 }));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(apiClient.get).mockResolvedValue({ data: { count: 1, next: null, previous: null, results: [CUSTOMER] } });
});

describe("OpenDentalRecordPage", () => {
  it("exige elegir al paciente antes de enviar", async () => {
    renderWithApp(<OpenDentalRecordPage />, { permissions: ["dental_records:write"] });

    fireEvent.click(screen.getByRole("button", { name: "Abrir expediente" }));

    expect(await screen.findByText("Elige al paciente.")).toBeInTheDocument();
    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it("envía el paciente y solo los datos clínicos llenados", async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ data: { id: "r9" } });
    renderWithApp(<OpenDentalRecordPage />, { permissions: ["dental_records:write"] });

    await chooseCustomer();
    fireEvent.change(screen.getByLabelText("Alergias"), { target: { value: "Látex" } });
    fireEvent.click(screen.getByRole("button", { name: "Abrir expediente" }));

    await waitFor(() =>
      expect(apiClient.post).toHaveBeenCalledWith("/modules/dental/records/", { customer: "c1", profile: { allergies: "Látex" } })
    );
  });

  it("muestra el error del servidor sin jerga técnica", async () => {
    vi.mocked(apiClient.post).mockRejectedValue(new Error("boom"));
    renderWithApp(<OpenDentalRecordPage />, { permissions: ["dental_records:write"] });

    await chooseCustomer();
    fireEvent.click(screen.getByRole("button", { name: "Abrir expediente" }));

    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });
});
