import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { AxiosRequestConfig } from "axios";
import { Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, apiClient } from "@/api/client";
import { EmployeeFormPage } from "@/features/employees/EmployeeFormPage";
import { EmployeeListPage } from "@/features/employees/EmployeeListPage";
import { renderWithApp } from "@/test-support/renderWithApp";
import type { Employee, Service } from "@/types/service";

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

const WRITE = ["employees:read", "employees:write", "scheduling:read"];
const BRANCHES = [{ id: "b1", name: "Norte", address: "", phone: "", timezone_override: "", is_active: true }];

function employee(overrides: Partial<Employee> = {}): Employee {
  return {
    id: "e1",
    user: null,
    branch: "b1",
    first_name: "Ana",
    last_name: "Pérez",
    full_name: "Ana Pérez",
    specialty: "Estilista",
    is_active: true,
    services: ["s1"],
    ...overrides,
  };
}

function service(id: string, name: string): Service {
  return { id, name, category: "", duration_minutes: 30, price: "10.00", status: "active", branches: [] };
}

function page<T>(results: T[], next: string | null = null, count = results.length) {
  return { data: { count, next, previous: null, results } };
}

function mockApi({ employees = [employee()], employeesCount }: { employees?: Employee[]; employeesCount?: number } = {}) {
  vi.mocked(apiClient.get).mockImplementation((url: string, config?: AxiosRequestConfig) => {
    const params = (config?.params ?? {}) as Record<string, unknown>;
    if (url === "/branches/") return Promise.resolve(page(BRANCHES));
    if (url === "/employees/") return Promise.resolve(page(employees, null, employeesCount ?? employees.length));
    if (url === "/employees/e1/") return Promise.resolve({ data: employee() });
    if (url === "/services/") {
      // Dos páginas: el servicio 21 solo existe en la segunda.
      return Promise.resolve(
        params.page === 2 ? page([service("s21", "Pintura completa")], null, 2) : page([service("s1", "Corte")], "next", 2)
      );
    }
    return Promise.reject(new Error(`URL no simulada: ${url}`));
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  mockApi();
});

describe("EmployeeListPage", () => {
  it("lista profesionales activos con sucursal, servicios y estado", async () => {
    renderWithApp(<EmployeeListPage />, { permissions: WRITE });

    const row = (await screen.findByText("Ana Pérez")).closest("tr") as HTMLElement;
    expect(within(row).getByText("Estilista")).toBeInTheDocument();
    expect(within(row).getByText("Norte")).toBeInTheDocument();
    expect(within(row).getByText("1 servicio")).toBeInTheDocument();
    expect(within(row).getByText("Activo")).toBeInTheDocument();
    const call = vi.mocked(apiClient.get).mock.calls.find(([url]) => url === "/employees/");
    expect(call?.[1]?.params).toMatchObject({ is_active: true, page: 1 });
  });

  it("enlaza al horario del profesional", async () => {
    renderWithApp(<EmployeeListPage />, { permissions: WRITE });

    expect(await screen.findByRole("link", { name: "Horario de Ana Pérez" })).toHaveAttribute("href", "/horarios?de=employee:e1");
  });

  it("sin permiso de escritura no ofrece crear, editar ni eliminar", async () => {
    renderWithApp(<EmployeeListPage />, { permissions: ["employees:read"] });

    await screen.findByText("Ana Pérez");
    expect(screen.queryByRole("link", { name: /Nuevo profesional/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Editar Ana Pérez" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Eliminar Ana Pérez" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Horario de Ana Pérez" })).not.toBeInTheDocument();
  });

  it("si no se puede eliminar (tiene citas) muestra el motivo del servidor en el diálogo", async () => {
    vi.mocked(apiClient.delete).mockRejectedValue(
      new ApiError({ message: "No se puede eliminar porque tiene registros asociados (por ejemplo, citas)." } as never, 409)
    );
    renderWithApp(<EmployeeListPage />, { permissions: WRITE });

    fireEvent.click(await screen.findByRole("button", { name: "Eliminar Ana Pérez" }));
    const dialog = await screen.findByRole("dialog", { name: "Eliminar profesional" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Eliminar" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent("tiene registros asociados");
    expect(apiClient.delete).toHaveBeenCalledWith("/employees/e1/");
  });

  it("pagina cuando hay más de 20 profesionales", async () => {
    mockApi({ employeesCount: 41 });
    renderWithApp(<EmployeeListPage />, { permissions: WRITE });

    expect(await screen.findByText("Página 1 de 3 · 41 profesionales")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Siguiente/ }));

    await waitFor(() => {
      const pages = vi.mocked(apiClient.get).mock.calls.filter(([url]) => url === "/employees/").map(([, c]) => (c?.params as { page: number }).page);
      expect(pages).toContain(2);
    });
  });

  it("estado vacío con acción para crear", async () => {
    mockApi({ employees: [] });
    renderWithApp(<EmployeeListPage />, { permissions: WRITE });

    expect(await screen.findByText("Aún no hay profesionales activos")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Nuevo profesional/ })).toHaveAttribute("href", "/profesionales/nuevo");
  });
});

function renderForm(route: string, mode: "create" | "edit") {
  return renderWithApp(
    <Routes>
      <Route path="/profesionales/nuevo" element={<EmployeeFormPage mode={mode} />} />
      <Route path="/profesionales/:id/editar" element={<EmployeeFormPage mode={mode} />} />
      <Route path="/profesionales" element={<p>Listado</p>} />
    </Routes>,
    { route, permissions: WRITE }
  );
}

describe("EmployeeFormPage", () => {
  it("ofrece servicios de todas las páginas, no solo los primeros 20", async () => {
    renderForm("/profesionales/nuevo", "create");

    expect(await screen.findByLabelText(/Pintura completa/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Corte/)).toBeInTheDocument();
  });

  it("crea un profesional con sucursal y servicios y vuelve al listado", async () => {
    vi.mocked(apiClient.post).mockImplementation((url: string) =>
      Promise.resolve({ data: url === "/employees/" ? employee({ id: "nuevo" }) : employee({ id: "nuevo" }) })
    );
    renderForm("/profesionales/nuevo", "create");

    fireEvent.change(await screen.findByLabelText("Nombre"), { target: { value: " Luis " } });
    fireEvent.change(screen.getByLabelText("Apellido"), { target: { value: "Mora" } });
    fireEvent.change(screen.getByLabelText("Sucursal"), { target: { value: "b1" } });
    fireEvent.click(screen.getByLabelText(/Pintura completa/));
    fireEvent.click(screen.getByRole("button", { name: "Crear profesional" }));

    await waitFor(() =>
      expect(apiClient.post).toHaveBeenCalledWith("/employees/", expect.objectContaining({ first_name: "Luis", last_name: "Mora", branch: "b1", is_active: true }))
    );
    await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith("/employees/nuevo/services/", { service_ids: ["s21"] }));
    expect(await screen.findByText("Listado")).toBeInTheDocument();
  });

  it("no envía sin nombre y apellido y lo indica junto al campo", async () => {
    renderForm("/profesionales/nuevo", "create");

    fireEvent.click(await screen.findByRole("button", { name: "Crear profesional" }));

    expect(await screen.findByText("Escribe el nombre.")).toBeInTheDocument();
    expect(screen.getByText("Escribe el apellido.")).toBeInTheDocument();
    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it("edita conservando los servicios asignados y puede quitar la sucursal", async () => {
    vi.mocked(apiClient.patch).mockResolvedValue({ data: employee() });
    vi.mocked(apiClient.post).mockResolvedValue({ data: employee() });
    renderForm("/profesionales/e1/editar", "edit");

    expect(await screen.findByLabelText("Nombre")).toHaveValue("Ana");
    expect(screen.getByLabelText(/Corte/)).toBeChecked();
    fireEvent.change(screen.getByLabelText("Sucursal"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledWith("/employees/e1/", expect.objectContaining({ branch: null })));
    await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith("/employees/e1/services/", { service_ids: ["s1"] }));
  });

  it("muestra el error del servidor y no sale del formulario", async () => {
    vi.mocked(apiClient.patch).mockRejectedValue(new ApiError({ message: "La sucursal indicada no existe." } as never, 400));
    renderForm("/profesionales/e1/editar", "edit");

    fireEvent.click(await screen.findByRole("button", { name: "Guardar cambios" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("La sucursal indicada no existe.");
    expect(screen.queryByText("Listado")).not.toBeInTheDocument();
  });
});
