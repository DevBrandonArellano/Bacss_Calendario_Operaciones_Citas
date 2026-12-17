import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { AxiosRequestConfig } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/api/client";
import { AuditPage } from "@/features/audit/AuditPage";
import { renderWithApp } from "@/test-support/renderWithApp";

vi.mock("@/api/client", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  ApiError: class ApiError extends Error {},
}));

const ENTRY = {
  id: "a1",
  user: "u1",
  user_name: "Ana Admin",
  user_email: "ana@demo.com",
  action: "update",
  action_label: "Actualización",
  entity_type: "Customer",
  entity_id: "c1",
  entity_label: "María Pérez",
  changes: { phone: { from: "0991", to: "0992" } },
  ip_address: "10.0.0.5",
  correlation_id: "0804f8ac-7ce6-4682-90df-92ea51a63305",
  created_at: "2026-12-17T15:30:00Z",
};

const FAILED_LOGIN = {
  ...ENTRY,
  id: "a2",
  user: null,
  user_name: "",
  user_email: "",
  action: "login_failed",
  action_label: "Inicio de sesión fallido",
  entity_type: "User",
  entity_label: "victima@demo.com",
  changes: { email: "victima@demo.com" },
};

const FACETS = {
  entity_types: ["Customer", "User"],
  actions: [
    { value: "update", label: "Actualización" },
    { value: "login_failed", label: "Inicio de sesión fallido" },
  ],
  users: [{ id: "u1", email: "ana@demo.com", name: "Ana Admin" }],
};

function mockApi(results = [ENTRY, FAILED_LOGIN]) {
  vi.mocked(apiClient.get).mockImplementation((url: string) => {
    if (url === "/audit-logs/filters/") return Promise.resolve({ data: FACETS });
    if (url === "/audit-logs/export/") return Promise.resolve({ data: new Blob(["csv"]) });
    return Promise.resolve({ data: { count: results.length, next: null, previous: null, results } });
  });
}

function listParams() {
  return vi
    .mocked(apiClient.get)
    .mock.calls.filter(([url]) => url === "/audit-logs/")
    .map(([, config]) => ((config as AxiosRequestConfig | undefined)?.params ?? {}) as Record<string, unknown>);
}

describe("AuditPage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockApi();
    window.URL.createObjectURL = vi.fn(() => "blob:x");
    window.URL.revokeObjectURL = vi.fn();
  });

  it("muestra quién hizo qué, sobre qué registro y qué cambió", async () => {
    renderWithApp(<AuditPage />, { permissions: ["audit:read"] });

    const table = await screen.findByRole("table", { name: /registro de auditoría/i });
    const rows = within(table).getAllByRole("row");
    expect(rows[1]).toHaveTextContent("Ana Admin");
    expect(rows[1]).toHaveTextContent("Actualización");
    expect(rows[1]).toHaveTextContent("Cliente");
    expect(rows[1]).toHaveTextContent("María Pérez");
    expect(rows[1]).toHaveTextContent("Teléfono: 0991 → 0992");
    expect(rows[1]).toHaveTextContent("0804F8AC");
    expect(rows[2]).toHaveTextContent("Inicio de sesión fallido");
    expect(rows[2]).toHaveTextContent("Sin sesión");
  });

  it("aplica los filtros al enviar y permite limpiarlos", async () => {
    renderWithApp(<AuditPage />, { permissions: ["audit:read"] });
    await screen.findByRole("table", { name: /registro de auditoría/i });

    fireEvent.change(screen.getByLabelText("Acción"), { target: { value: "login_failed" } });
    fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-12-01" } });
    fireEvent.change(screen.getByLabelText("Código de soporte"), { target: { value: "0804f8ac" } });
    fireEvent.click(screen.getByRole("button", { name: "Filtrar" }));

    await waitFor(() =>
      expect(listParams()[listParams().length - 1]).toMatchObject({ action: "login_failed", date_from: "2026-12-01", request_id: "0804F8AC", page: 1 })
    );

    fireEvent.click(screen.getByRole("button", { name: "Limpiar" }));
    await waitFor(() => expect(listParams()[listParams().length - 1]).toEqual({ page: 1 }));
  });

  it("el código de soporte en la URL llega filtrado (enlace desde un error)", async () => {
    renderWithApp(<AuditPage />, { permissions: ["audit:read"], route: "/auditoria?request_id=0804F8AC", path: "/auditoria" });

    await waitFor(() => expect(listParams()[0]).toMatchObject({ request_id: "0804F8AC" }));
    expect(screen.getByLabelText("Código de soporte")).toHaveValue("0804F8AC");
  });

  it("exporta a CSV con los filtros aplicados", async () => {
    renderWithApp(<AuditPage />, { permissions: ["audit:read"] });
    await screen.findByRole("table", { name: /registro de auditoría/i });

    fireEvent.change(screen.getByLabelText("Acción"), { target: { value: "update" } });
    fireEvent.click(screen.getByRole("button", { name: "Filtrar" }));
    fireEvent.click(screen.getByRole("button", { name: /Exportar CSV/ }));

    await waitFor(() => {
      const exportCall = vi.mocked(apiClient.get).mock.calls.find(([url]) => url === "/audit-logs/export/");
      expect(exportCall?.[1]).toMatchObject({ params: { action: "update" }, responseType: "blob" });
    });
  });

  it("sin registros muestra un estado vacío claro", async () => {
    mockApi([]);
    renderWithApp(<AuditPage />, { permissions: ["audit:read"] });

    expect(await screen.findByText("No hay registros con estos filtros.")).toBeInTheDocument();
  });
});
