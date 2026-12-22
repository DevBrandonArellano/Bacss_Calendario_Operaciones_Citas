import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/api/client";
import { LabOrderDetailPage } from "@/features/laboratory/LabOrderDetailPage";
import { LabOrderListPage } from "@/features/laboratory/LabOrderListPage";
import { PatientFormPage } from "@/features/laboratory/PatientFormPage";
import { renderWithApp } from "@/test-support/renderWithApp";

vi.mock("@/api/client", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  ApiError: class ApiError extends Error {},
}));

const navigate = vi.fn();
vi.mock("react-router-dom", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-router-dom")>()),
  useNavigate: () => navigate,
}));

const WRITE = ["laboratory:read", "laboratory:write", "employees:read"];
const ORDER = {
  id: "o1",
  patient: "p1",
  patient_name: "Elena Ramírez",
  ordering_employee: "e1",
  ordering_employee_name: "Andrea Bioquímica",
  status: "sample_pending",
  ordered_at: "2026-12-10T10:00:00Z",
  tests: [
    { id: "t1", lab_order: "o1", test_code: "GLU", test_name: "Glucosa", status: "sample_taken", sample: { id: "s1", sample_type: "Sangre", collected_at: null, collected_by_employee: null, status: "collected" }, result: null },
  ],
};
const PATIENT = { id: "p1", customer: null, customer_name: null, first_name: "Elena", last_name: "Ramírez", document_number: "0102", birth_date: null, sex: "", medical_notes: "" };

function page(results: unknown[]) {
  return { data: { count: results.length, next: null, previous: null, results } };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(apiClient.get).mockImplementation((url: string) => {
    if (url === "/modules/laboratory/lab-orders/") return Promise.resolve(page([ORDER]));
    if (url === "/modules/laboratory/lab-orders/o1/") return Promise.resolve({ data: ORDER });
    if (url === "/modules/laboratory/patients/") return Promise.resolve(page([PATIENT]));
    if (url === "/employees/") return Promise.resolve(page([{ id: "e1", full_name: "Andrea Bioquímica" }]));
    return Promise.reject(new Error(url));
  });
});

describe("LabOrderListPage", () => {
  it("lista pedidos con paciente, quién solicita y pruebas", async () => {
    renderWithApp(<LabOrderListPage />, { permissions: WRITE });

    expect(await screen.findByText("Elena Ramírez")).toBeInTheDocument();
    expect(screen.getByText("1 prueba")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getByText("Esperando toma de muestra")).toBeInTheDocument();
  });

  it("crea un pedido buscando al paciente, con pruebas recortadas, y abre su detalle", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { ...ORDER, id: "o9" } });
    renderWithApp(<LabOrderListPage />, { permissions: WRITE });

    fireEvent.change(await screen.findByLabelText("Paciente"), { target: { value: "Elena" } });
    fireEvent.click(await screen.findByRole("button", { name: /Elena Ramírez/ }, { timeout: 2000 }));
    await screen.findByRole("option", { name: "Andrea Bioquímica" });
    fireEvent.change(screen.getByLabelText("Profesional que solicita"), { target: { value: "e1" } });
    fireEvent.change(screen.getByLabelText("Código de la prueba 1"), { target: { value: " glu " } });
    fireEvent.change(screen.getByLabelText("Nombre de la prueba 1"), { target: { value: "Glucosa" } });
    fireEvent.click(screen.getByRole("button", { name: "Crear pedido" }));

    await waitFor(() =>
      expect(apiClient.post).toHaveBeenCalledWith("/modules/laboratory/lab-orders/", {
        patient_id: "p1",
        ordering_employee_id: "e1",
        tests: [{ test_code: "glu", test_name: "Glucosa" }],
      })
    );
    expect(navigate).toHaveBeenCalledWith("/laboratorio/pedidos/o9");
  });

  it("no crea sin paciente, profesional ni pruebas", async () => {
    renderWithApp(<LabOrderListPage />, { permissions: WRITE });

    fireEvent.click(await screen.findByRole("button", { name: "Crear pedido" }));

    expect(await screen.findByText("Elige el paciente.")).toBeInTheDocument();
    expect(screen.getByText("Elige quién solicita el pedido.")).toBeInTheDocument();
    expect(screen.getByText("Agrega al menos una prueba.")).toBeInTheDocument();
    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it("solo lectura: sin formulario de alta", async () => {
    renderWithApp(<LabOrderListPage />, { permissions: ["laboratory:read"] });

    await screen.findByText("Elena Ramírez");
    expect(screen.queryByRole("button", { name: "Crear pedido" })).not.toBeInTheDocument();
  });
});

describe("LabOrderDetailPage", () => {
  it("muestra paciente, solicitante y la muestra traducida", async () => {
    renderWithApp(<LabOrderDetailPage />, { permissions: WRITE, route: "/laboratorio/pedidos/o1", path: "/laboratorio/pedidos/:id" });

    expect(await screen.findByRole("heading", { name: "Pedido de Elena Ramírez" })).toBeInTheDocument();
    expect(screen.getByText(/Andrea Bioquímica/)).toBeInTheDocument();
    expect(screen.getByText("Sangre · Recolectada")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Gestionar Glucosa" })).toHaveAttribute("href", "/laboratorio/pruebas/t1");
  });
});

describe("PatientFormPage", () => {
  it("valida nombre y apellido y guarda recortado", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: PATIENT });
    renderWithApp(<PatientFormPage mode="create" />, { permissions: [...WRITE, "customers:read"] });

    fireEvent.click(await screen.findByRole("button", { name: "Registrar paciente" }));
    expect(await screen.findByText("Escribe el nombre.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: " Elena " } });
    fireEvent.change(screen.getByLabelText("Apellido"), { target: { value: "Ramírez" } });
    fireEvent.click(screen.getByRole("button", { name: "Registrar paciente" }));

    await waitFor(() =>
      expect(apiClient.post).toHaveBeenCalledWith("/modules/laboratory/patients/", expect.objectContaining({ first_name: "Elena", customer: null }))
    );
    expect(navigate).toHaveBeenCalledWith("/laboratorio/pacientes");
  });

  it("al editar muestra el cliente vinculado por su nombre", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: { ...PATIENT, customer: "c1", customer_name: "Elena Cliente" } });
    renderWithApp(<PatientFormPage mode="edit" />, { permissions: WRITE, route: "/laboratorio/pacientes/p1/editar", path: "/laboratorio/pacientes/:id/editar" });

    expect(await screen.findByText("Elena Cliente")).toBeInTheDocument();
  });
});
