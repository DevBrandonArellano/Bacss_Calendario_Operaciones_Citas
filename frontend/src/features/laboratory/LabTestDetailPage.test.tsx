import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/api/client";
import { LabTestDetailPage } from "@/features/laboratory/LabTestDetailPage";
import { renderWithApp } from "@/test-support/renderWithApp";

const { MockApiError } = vi.hoisted(() => {
  class MockApiError extends Error {
    status?: number;
    constructor(message: string, status?: number) {
      super(message);
      this.status = status;
    }
  }
  return { MockApiError };
});

vi.mock("@/api/client", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  ApiError: MockApiError,
}));

const BASE = {
  id: "test-1",
  lab_order: "order-1",
  patient_name: "Elena Ramírez",
  test_code: "HEM001",
  test_name: "Hemograma completo",
  status: "ordered",
  sample: null,
  result: null,
};
const RESULT = {
  id: "res-1",
  lab_test: "test-1",
  result_value: "13.5",
  unit: "g/dL",
  reference_range: "12-16",
  observations: "",
  validated_by_employee: null,
  validated_at: null,
};
const LAB_WRITE = ["laboratory:read", "laboratory:write", "lab_results:read"];

function renderPage(test: Record<string, unknown>, permissions = LAB_WRITE) {
  vi.mocked(apiClient.get).mockImplementation((url: string) => {
    if (url === "/modules/laboratory/lab-tests/test-1/") return Promise.resolve({ data: test });
    if (url === "/modules/laboratory/lab-results/res-1/") return Promise.resolve({ data: RESULT });
    return Promise.reject(new Error(url));
  });
  return renderWithApp(<LabTestDetailPage />, { route: "/laboratorio/pruebas/test-1", path: "/laboratorio/pruebas/:id", permissions });
}

beforeEach(() => vi.resetAllMocks());

describe("LabTestDetailPage", () => {
  it("muestra la prueba, el paciente y el botón para avanzar desde 'ordered'", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: {} });
    renderPage(BASE);

    expect(await screen.findByRole("heading", { name: "HEM001 · Hemograma completo" })).toBeInTheDocument();
    expect(screen.getByText("Paciente: Elena Ramírez")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Marcar esperando toma de muestra" }));

    await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith("/modules/laboratory/lab-tests/test-1/transition/", { status: "sample_pending" }));
  });

  it("si registrar la muestra falla, conserva lo escrito y muestra el motivo", async () => {
    vi.mocked(apiClient.post).mockRejectedValueOnce(new MockApiError("La prueba ya tiene muestra.", 409));
    renderPage({ ...BASE, status: "sample_pending" });

    fireEvent.change(await screen.findByLabelText("Tipo de muestra"), { target: { value: "Sangre venosa" } });
    fireEvent.click(screen.getByRole("button", { name: "Registrar muestra" }));

    expect(await screen.findByText("La prueba ya tiene muestra.")).toBeInTheDocument();
    expect(screen.getByLabelText("Tipo de muestra")).toHaveValue("Sangre venosa");
  });

  it("no registra un resultado sin valor", async () => {
    renderPage({ ...BASE, status: "processing" });

    fireEvent.click(await screen.findByRole("button", { name: "Registrar resultado" }));

    expect(await screen.findByText("Escribe el valor del resultado.")).toBeInTheDocument();
    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it("carga y muestra el resultado clínico cuando el usuario tiene permiso", async () => {
    renderPage({ ...BASE, status: "result_available", result: { id: "res-1" } });

    expect(await screen.findByText("13.5 g/dL")).toBeInTheDocument();
    expect(screen.getByText("12-16")).toBeInTheDocument();
  });

  it("muestra un mensaje cuando el usuario no tiene permiso para ver el resultado", async () => {
    vi.mocked(apiClient.get).mockImplementation((url: string) =>
      url === "/modules/laboratory/lab-tests/test-1/"
        ? Promise.resolve({ data: { ...BASE, status: "result_available", result: { id: "res-1" } } })
        : Promise.reject(new MockApiError("Prohibido", 403))
    );
    renderWithApp(<LabTestDetailPage />, { route: "/laboratorio/pruebas/test-1", path: "/laboratorio/pruebas/:id", permissions: ["laboratory:read"] });

    expect(await screen.findByText("No tienes permiso para ver el valor clínico de este resultado.")).toBeInTheDocument();
  });

  it("validar exige lab_results:write y se confirma antes de enviarse", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: {} });
    renderPage({ ...BASE, status: "result_available", result: { id: "res-1" } }, [...LAB_WRITE, "lab_results:write"]);

    fireEvent.click(await screen.findByRole("button", { name: "Validar resultado" }));
    expect(apiClient.post).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("dialog", { name: "Validar resultado" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Validar" }));

    await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith("/modules/laboratory/lab-tests/test-1/validate/", {}));
  });

  it("sin lab_results:write no ofrece validar y explica por qué", async () => {
    renderPage({ ...BASE, status: "result_available", result: { id: "res-1" } });

    expect(await screen.findByText(/Solo quien tiene permiso para validar/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Validar resultado" })).not.toBeInTheDocument();
  });
});
