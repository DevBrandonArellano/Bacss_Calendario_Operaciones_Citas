import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, apiClient } from "@/api/client";
import { ServiceFormPage } from "@/features/services/ServiceFormPage";
import { ServiceListPage } from "@/features/services/ServiceListPage";
import { renderWithApp } from "@/test-support/renderWithApp";
import type { Service } from "@/types/service";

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

const WRITE = ["services:read", "services:write"];
const BRANCHES = [
  { id: "b1", name: "Norte", address: "", phone: "", timezone_override: "", is_active: true },
  { id: "b2", name: "Sur", address: "", phone: "", timezone_override: "", is_active: true },
];

function service(overrides: Partial<Service> = {}): Service {
  return { id: "s1", name: "Cambio de aceite", category: "Mantenimiento", duration_minutes: 45, price: "25.00", status: "active", branches: [], ...overrides };
}

function page<T>(results: T[], count = results.length) {
  return { data: { count, next: null, previous: null, results } };
}

function mockApi(services: Service[] = [service()]) {
  vi.mocked(apiClient.get).mockImplementation((url: string) => {
    if (url === "/services/") return Promise.resolve(page(services));
    if (url === "/services/s1/") return Promise.resolve({ data: service({ branches: ["b2"] }) });
    if (url === "/branches/") return Promise.resolve(page(BRANCHES));
    return Promise.reject(new Error(`URL no simulada: ${url}`));
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  mockApi();
});

describe("ServiceListPage", () => {
  it("muestra nombre, categoría, duración, precio en la moneda de la empresa y estado", async () => {
    renderWithApp(<ServiceListPage />, { permissions: WRITE, currency: "USD" });

    const row = (await screen.findByText("Cambio de aceite")).closest("tr") as HTMLElement;
    expect(within(row).getByText("Mantenimiento")).toBeInTheDocument();
    expect(within(row).getByText("45 min")).toBeInTheDocument();
    expect(within(row).getByText(/25[.,]00/)).toBeInTheDocument();
    expect(within(row).getByText("Activo")).toBeInTheDocument();
  });

  it("muestra un estado vacío cuando no hay servicios", async () => {
    mockApi([]);
    renderWithApp(<ServiceListPage />, { permissions: WRITE });

    expect(await screen.findByText("No se encontraron servicios")).toBeInTheDocument();
  });

  it("filtra por estado volviendo a la primera página", async () => {
    renderWithApp(<ServiceListPage />, { permissions: WRITE });

    fireEvent.change(await screen.findByLabelText("Estado"), { target: { value: "inactive" } });

    await waitFor(() => {
      const calls = vi.mocked(apiClient.get).mock.calls.filter(([url]) => url === "/services/");
      const last = calls[calls.length - 1];
      expect(last?.[1]?.params).toMatchObject({ status: "inactive", page: 1 });
    });
  });

  it("solo lectura: sin crear, editar ni eliminar", async () => {
    renderWithApp(<ServiceListPage />, { permissions: ["services:read"] });

    await screen.findByText("Cambio de aceite");
    expect(screen.queryByRole("link", { name: /Nuevo servicio/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "Acciones" })).not.toBeInTheDocument();
  });

  it("muestra por qué no se pudo eliminar", async () => {
    vi.mocked(apiClient.delete).mockRejectedValue(new ApiError({ message: "No se puede eliminar porque tiene registros asociados." } as never, 409));
    renderWithApp(<ServiceListPage />, { permissions: WRITE });

    fireEvent.click(await screen.findByRole("button", { name: "Eliminar Cambio de aceite" }));
    const dialog = await screen.findByRole("dialog", { name: "Eliminar servicio" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Eliminar" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent("registros asociados");
  });
});

function renderForm(route: string, mode: "create" | "edit") {
  return renderWithApp(
    <Routes>
      <Route path="/servicios/nuevo" element={<ServiceFormPage mode={mode} />} />
      <Route path="/servicios/:id/editar" element={<ServiceFormPage mode={mode} />} />
      <Route path="/servicios" element={<p>Listado</p>} />
    </Routes>,
    { route, permissions: WRITE }
  );
}

describe("ServiceFormPage", () => {
  it("crea un servicio limitado a una sucursal", async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ data: service() });
    renderForm("/servicios/nuevo", "create");

    expect(await screen.findByText("Sin marcar ninguna, se ofrece en todas las sucursales.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: " Alineación " } });
    fireEvent.change(screen.getByLabelText(/Duración/), { target: { value: "60" } });
    fireEvent.change(screen.getByLabelText("Precio"), { target: { value: "35.5" } });
    fireEvent.click(screen.getByLabelText("Norte"));
    fireEvent.click(screen.getByRole("button", { name: "Crear servicio" }));

    await waitFor(() =>
      expect(apiClient.post).toHaveBeenCalledWith("/services/", {
        name: "Alineación",
        category: "",
        duration_minutes: 60,
        price: "35.5",
        status: "active",
        branches: ["b1"],
      })
    );
    expect(await screen.findByText("Listado")).toBeInTheDocument();
  });

  it("no envía con duración 0 y lo explica junto al campo", async () => {
    renderForm("/servicios/nuevo", "create");

    fireEvent.change(await screen.findByLabelText("Nombre"), { target: { value: "Corte" } });
    fireEvent.change(screen.getByLabelText(/Duración/), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Crear servicio" }));

    expect(await screen.findByText(/La duración debe ser/)).toBeInTheDocument();
    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it("edita conservando sus sucursales", async () => {
    vi.mocked(apiClient.patch).mockResolvedValue({ data: service() });
    renderForm("/servicios/s1/editar", "edit");

    expect(await screen.findByLabelText("Sur")).toBeChecked();
    fireEvent.change(screen.getByLabelText("Estado"), { target: { value: "inactive" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() =>
      expect(apiClient.patch).toHaveBeenCalledWith("/services/s1/", expect.objectContaining({ status: "inactive", branches: ["b2"] }))
    );
  });
});
