import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { AxiosRequestConfig } from "axios";
import { Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, apiClient } from "@/api/client";
import { CustomerFormPage } from "@/features/customers/CustomerFormPage";
import { CustomerHistoryPage } from "@/features/customers/CustomerHistoryPage";
import { CustomerListPage } from "@/features/customers/CustomerListPage";
import { SEARCH_DEBOUNCE_MS } from "@/hooks/useDebouncedValue";
import { renderWithApp } from "@/test-support/renderWithApp";
import type { Appointment } from "@/types/appointment";
import type { Customer, CustomerHistory } from "@/types/customer";

vi.mock("@/api/client", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  ApiError: class ApiError extends Error {
    status?: number;
    constructor(body: { message: string }, status?: number) {
      super(body.message);
      this.status = status;
    }
  },
}));

// Los paneles de documentos y tareas tienen sus propias pruebas.
vi.mock("@/features/documents/DocumentsPanel", () => ({ DocumentsPanel: () => <p>Panel de documentos</p> }));
vi.mock("@/features/tasks/TasksPanel", () => ({ TasksPanel: () => <p>Panel de tareas</p> }));

const WRITE = ["customers:read", "customers:write", "appointments:write", "payments:write"];

function customer(overrides: Partial<Customer> = {}): Customer {
  return {
    id: "c1",
    branch: null,
    first_name: "María",
    last_name: "Pérez",
    full_name: "María Pérez",
    document_type: "Cédula",
    document_number: "0912345678",
    phone: "0999999999",
    email: "maria@correo.ec",
    address: "",
    birth_date: null,
    notes: "",
    status: "active",
    registered_at: "2026-01-10T15:00:00Z",
    ...overrides,
  };
}

const APPOINTMENT: Appointment = {
  id: "a1",
  branch: "b1",
  branch_name: "Norte",
  customer: "c1",
  customer_name: "María Pérez",
  service: "s1",
  service_name: "Corte",
  employee: "e1",
  employee_name: "Ana Prof",
  appointment_date: "2026-12-01",
  start_time: "10:00:00",
  end_time: "10:30:00",
  duration_minutes: 30,
  status: "completed",
  notes: "",
  price: "10.00",
  payment_status: "paid",
  booking_channel: "staff",
};

function history(overrides: Partial<CustomerHistory> = {}): CustomerHistory {
  return {
    id: "c1",
    full_name: "María Pérez",
    status: "active",
    registered_at: "2026-01-10T15:00:00Z",
    appointments: [APPOINTMENT],
    payments: [],
    documents: [],
    notes_log: [],
    ...overrides,
  };
}

function page<T>(results: T[], count = results.length) {
  return { data: { count, next: null, previous: null, results } };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(apiClient.get).mockImplementation((url: string, config?: AxiosRequestConfig) => {
    void config;
    if (url === "/customers/" || url === "/customers/search/") return Promise.resolve(page([customer()]));
    if (url === "/customers/c1/") return Promise.resolve({ data: customer() });
    if (url === "/customers/c1/history/") return Promise.resolve({ data: history() });
    return Promise.reject(new Error(`URL no simulada: ${url}`));
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("CustomerListPage", () => {
  it("muestra cliente con documento, contacto, estado y acceso al historial", async () => {
    renderWithApp(<CustomerListPage />, { permissions: WRITE });

    const row = (await screen.findByText("María Pérez")).closest("tr") as HTMLElement;
    expect(within(row).getByText("Cédula 0912345678")).toBeInTheDocument();
    expect(within(row).getByText("0999999999")).toBeInTheDocument();
    expect(within(row).getByText("maria@correo.ec")).toBeInTheDocument();
    expect(within(row).getByRole("link", { name: "Historial de María Pérez" })).toHaveAttribute("href", "/clientes/c1/historial");
  });

  it("busca una sola vez tras dejar de escribir, usando el endpoint de búsqueda", async () => {
    renderWithApp(<CustomerListPage />, { permissions: WRITE });
    await screen.findByText("María Pérez");
    vi.useFakeTimers();

    const input = screen.getByLabelText("Buscar");
    fireEvent.change(input, { target: { value: "Ma" } });
    fireEvent.change(input, { target: { value: "Mar" } });
    fireEvent.change(input, { target: { value: "Marí" } });
    await act(async () => {
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
    });
    vi.useRealTimers();

    await waitFor(() => {
      const searches = vi.mocked(apiClient.get).mock.calls.filter(([url]) => url === "/customers/search/");
      expect(searches).toHaveLength(1);
      expect(searches[0][1]?.params).toMatchObject({ q: "Marí", page: 1 });
    });
  });

  it("sin coincidencias explica cómo seguir", async () => {
    vi.mocked(apiClient.get).mockResolvedValue(page([]));
    renderWithApp(<CustomerListPage />, { permissions: WRITE, route: "/clientes" });

    fireEvent.change(await screen.findByLabelText("Estado"), { target: { value: "inactive" } });

    expect(await screen.findByText("Ningún cliente coincide con la búsqueda")).toBeInTheDocument();
  });

  it("solo lectura: historial sí, editar/eliminar/crear no", async () => {
    renderWithApp(<CustomerListPage />, { permissions: ["customers:read"] });

    await screen.findByText("María Pérez");
    expect(screen.getByRole("link", { name: "Historial de María Pérez" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Editar María Pérez" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Eliminar María Pérez" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Nuevo cliente/ })).not.toBeInTheDocument();
  });

  it("al no poder eliminar muestra el motivo del servidor", async () => {
    vi.mocked(apiClient.delete).mockRejectedValue(new ApiError({ message: "No se puede eliminar porque tiene registros asociados." } as never, 409));
    renderWithApp(<CustomerListPage />, { permissions: WRITE });

    fireEvent.click(await screen.findByRole("button", { name: "Eliminar María Pérez" }));
    const dialog = await screen.findByRole("dialog", { name: "Eliminar cliente" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Eliminar" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent("registros asociados");
  });
});

function renderRoutes(route: string, permissions = WRITE) {
  return renderWithApp(
    <Routes>
      <Route path="/clientes" element={<p>Listado</p>} />
      <Route path="/clientes/nuevo" element={<CustomerFormPage mode="create" />} />
      <Route path="/clientes/:id/editar" element={<CustomerFormPage mode="edit" />} />
      <Route path="/clientes/:id/historial" element={<CustomerHistoryPage />} />
    </Routes>,
    { route, permissions }
  );
}

describe("CustomerFormPage", () => {
  it("crea un cliente con datos recortados y abre su historial", async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ data: customer() });
    renderRoutes("/clientes/nuevo");

    fireEvent.change(await screen.findByLabelText("Nombre"), { target: { value: " María " } });
    fireEvent.change(screen.getByLabelText("Apellido"), { target: { value: "Pérez" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: " maria@correo.ec " } });
    fireEvent.click(screen.getByRole("button", { name: "Crear cliente" }));

    await waitFor(() =>
      expect(apiClient.post).toHaveBeenCalledWith("/customers/", expect.objectContaining({ first_name: "María", email: "maria@correo.ec", status: "active" }))
    );
    expect(await screen.findByRole("heading", { name: "María Pérez", level: 1 })).toBeInTheDocument();
  });

  it("no envía con un email mal escrito", async () => {
    renderRoutes("/clientes/nuevo");

    fireEvent.change(await screen.findByLabelText("Nombre"), { target: { value: "María" } });
    fireEvent.change(screen.getByLabelText("Apellido"), { target: { value: "Pérez" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "maria.correo" } });
    fireEvent.click(screen.getByRole("button", { name: "Crear cliente" }));

    expect(await screen.findByText(/Revisa el email/)).toBeInTheDocument();
    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it("edita y vuelve al listado", async () => {
    vi.mocked(apiClient.patch).mockResolvedValue({ data: customer() });
    renderRoutes("/clientes/c1/editar");

    expect(await screen.findByLabelText("Número de documento")).toHaveValue("0912345678");
    fireEvent.change(screen.getByLabelText("Teléfono"), { target: { value: "0988888888" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledWith("/customers/c1/", expect.objectContaining({ phone: "0988888888" })));
    expect(await screen.findByText("Listado")).toBeInTheDocument();
  });
});

describe("CustomerHistoryPage", () => {
  it("lista las citas del cliente con servicio, profesional y estado", async () => {
    renderRoutes("/clientes/c1/historial");

    const table = await screen.findByRole("table", { name: /Citas de María Pérez/ });
    const row = within(table).getByText("Corte").closest("tr") as HTMLElement;
    expect(within(row).getByText("Ana Prof")).toBeInTheDocument();
    expect(within(row).getByText(/10:00/)).toBeInTheDocument();
    expect(within(row).getByText("Completada")).toBeInTheDocument();
  });

  it("«Nueva cita» abre la reserva con el cliente precargado", async () => {
    renderRoutes("/clientes/c1/historial");

    const link = await screen.findByRole("link", { name: /Nueva cita/ });
    const url = new URL(link.getAttribute("href") ?? "", "http://x");
    expect(url.pathname).toBe("/citas/nueva");
    expect(url.searchParams.get("customer")).toBe("c1");
    expect(url.searchParams.get("customerName")).toBe("María Pérez");
  });

  it("un cliente inactivo no ofrece nueva cita; sin permisos no se puede editar", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: history({ status: "inactive", appointments: [] }) });
    renderRoutes("/clientes/c1/historial", ["customers:read", "appointments:write"]);

    expect(await screen.findByText("Sin citas registradas todavía.")).toBeInTheDocument();
    expect(screen.getByText("Inactivo")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Nueva cita/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Editar/ })).not.toBeInTheDocument();
  });

  it("error de red con reintento", async () => {
    vi.mocked(apiClient.get).mockRejectedValue(new Error("Network Error"));
    renderRoutes("/clientes/c1/historial");

    expect(await screen.findByText("No se pudo cargar el historial del cliente")).toBeInTheDocument();
  });
});
