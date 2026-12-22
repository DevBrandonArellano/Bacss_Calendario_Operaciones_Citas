import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/api/client";
import { MotorcycleFormPage } from "@/features/moto/MotorcycleFormPage";
import { MotorcycleHistoryPage } from "@/features/moto/MotorcycleHistoryPage";
import { WorkOrderListPage } from "@/features/moto/WorkOrderListPage";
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

const WRITE = ["moto:read", "moto:write", "customers:read"];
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
const ORDER = {
  id: "wo-1",
  motorcycle: "m1",
  motorcycle_plate: "ABC-123",
  motorcycle_label: "Yamaha FZ",
  customer_name: "Carlos Andrade",
  appointment: null,
  status: "in_repair",
  total: "40.00",
  diagnosis_notes: "",
  received_at: "2026-12-01T10:00:00Z",
  delivered_at: null,
  items: [],
};

function page(results: unknown[]) {
  return { data: { count: results.length, next: null, previous: null, results } };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(apiClient.get).mockImplementation((url: string) => {
    if (url === "/modules/moto/motorcycles/m1/") return Promise.resolve({ data: MOTO });
    if (url === "/modules/moto/motorcycles/m1/history/") return Promise.resolve(page([]));
    if (url === "/modules/moto/work-orders/") return Promise.resolve(page([ORDER]));
    if (url === "/modules/moto/motorcycles/") return Promise.resolve(page([MOTO]));
    if (url === "/customers/search/" || url === "/customers/") return Promise.resolve(page([{ id: "c1", full_name: "Carlos Andrade", document_number: "", phone: "" }]));
    return Promise.reject(new Error(`URL inesperada ${url}`));
  });
});

describe("MotorcycleFormPage", () => {
  it("valida, normaliza la placa y lleva al historial de la moto nueva", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { ...MOTO, id: "m9" } });
    renderWithApp(<MotorcycleFormPage mode="create" />, { permissions: WRITE, route: "/motos/nueva?customer=c1&customerName=Carlos%20Andrade" });

    fireEvent.click(await screen.findByRole("button", { name: "Registrar moto" }));
    expect(await screen.findByText("Escribe la placa.")).toBeInTheDocument();
    expect(apiClient.post).not.toHaveBeenCalled();

    expect(screen.getByText("Carlos Andrade")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Placa"), { target: { value: " abc-999 " } });
    fireEvent.change(screen.getByLabelText("Marca"), { target: { value: "Honda" } });
    fireEvent.change(screen.getByLabelText("Modelo"), { target: { value: "CB190" } });
    fireEvent.click(screen.getByRole("button", { name: "Registrar moto" }));

    await waitFor(() =>
      expect(apiClient.post).toHaveBeenCalledWith("/modules/moto/motorcycles/", expect.objectContaining({ customer: "c1", plate: "ABC-999", brand: "Honda" }))
    );
    expect(navigate).toHaveBeenCalledWith("/motos/m9/historial");
  });

  it("al editar muestra el dueño actual sin tener que buscarlo", async () => {
    renderWithApp(<MotorcycleFormPage mode="edit" />, { permissions: WRITE, route: "/motos/m1/editar", path: "/motos/:id/editar" });

    expect(await screen.findByDisplayValue("ABC-123")).toBeInTheDocument();
    expect(screen.getByText("Carlos Andrade")).toBeInTheDocument();
  });
});

describe("MotorcycleHistoryPage", () => {
  it("muestra la moto, su dueño enlazado, sus órdenes y el acceso a una orden nueva", async () => {
    renderWithApp(<MotorcycleHistoryPage />, { permissions: WRITE, route: "/motos/m1/historial", path: "/motos/:id/historial" });

    expect(await screen.findByRole("heading", { name: "ABC-123" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Carlos Andrade" })).toHaveAttribute("href", "/clientes/c1/historial");
    expect(await screen.findByText("En reparación")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Nueva orden de trabajo/ }).getAttribute("href")).toContain("/ordenes-trabajo?motorcycle=m1");
  });

  it("valida la entrada de historial antes de enviarla", async () => {
    renderWithApp(<MotorcycleHistoryPage />, { permissions: WRITE, route: "/motos/m1/historial", path: "/motos/:id/historial" });

    fireEvent.click(await screen.findByRole("button", { name: "Agregar al historial" }));

    expect(await screen.findByText("Describe qué se hizo.")).toBeInTheDocument();
    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it("solo lectura: sin formulario ni acciones", async () => {
    renderWithApp(<MotorcycleHistoryPage />, { permissions: ["moto:read"], route: "/motos/m1/historial", path: "/motos/:id/historial" });

    await screen.findByRole("heading", { name: "ABC-123" });
    expect(screen.queryByRole("button", { name: "Agregar al historial" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Nueva orden/ })).not.toBeInTheDocument();
  });
});

describe("WorkOrderListPage", () => {
  it("lista con placa, dueño y estado; crea una orden con la moto precargada y abre su detalle", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { ...ORDER, id: "wo-2" } });
    renderWithApp(<WorkOrderListPage />, { permissions: WRITE, route: "/ordenes-trabajo?motorcycle=m1&motorcycleLabel=ABC-123%20%C2%B7%20Yamaha%20FZ" });

    expect(await screen.findByText("Yamaha FZ")).toBeInTheDocument();
    expect(screen.getByText("ABC-123 · Yamaha FZ")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Crear orden de trabajo" }));

    await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith("/modules/moto/work-orders/", { motorcycle_id: "m1", diagnosis_notes: "" }));
    expect(navigate).toHaveBeenCalledWith("/ordenes-trabajo/wo-2");
  });

  it("no crea sin moto", async () => {
    renderWithApp(<WorkOrderListPage />, { permissions: WRITE });

    fireEvent.click(await screen.findByRole("button", { name: "Crear orden de trabajo" }));

    expect(await screen.findByText("Elige la moto que ingresa al taller.")).toBeInTheDocument();
    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it("solo lectura: sin formulario de alta", async () => {
    renderWithApp(<WorkOrderListPage />, { permissions: ["moto:read"] });

    await screen.findByText("Yamaha FZ");
    expect(screen.queryByRole("heading", { name: "Nueva orden de trabajo" })).not.toBeInTheDocument();
  });
});
