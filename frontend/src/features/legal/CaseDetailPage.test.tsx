import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/api/client";
import { CaseDetailPage } from "@/features/legal/CaseDetailPage";
import { renderWithApp } from "@/test-support/renderWithApp";

vi.mock("@/api/client", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  ApiError: class ApiError extends Error {},
}));

const CASE = {
  id: "case-1",
  case_number: "LEG-0001",
  customer: "cust-1",
  customer_name: "Rosa Salinas",
  case_type: "Civil",
  responsible_lawyer: "emp-1",
  responsible_lawyer_name: "Marco Abogado",
  status: "new",
  opened_at: "2026-01-01",
  closed_at: null,
  priority: "high",
  description: "",
};

const EMPTY_PAGE = { count: 0, next: null, previous: null, results: [] };

function mockGetByUrl(overrides: Record<string, unknown> = {}) {
  vi.mocked(apiClient.get).mockImplementation((url: string) => {
    if (url === "/modules/legal/cases/case-1/") {
      return Promise.resolve({ data: overrides.legalCase ?? CASE });
    }
    return Promise.resolve({ data: EMPTY_PAGE });
  });
}

function renderPage() {
  return renderWithApp(<CaseDetailPage />, { route: "/legal/casos/case-1", path: "/legal/casos/:id", permissions: ["legal:read", "legal:write"] });
}

describe("CaseDetailPage", () => {
  beforeEach(() => {
    vi.mocked(apiClient.get).mockReset();
    vi.mocked(apiClient.post).mockReset();
  });

  it("muestra el caso y los botones de transición válidos desde 'new'", async () => {
    mockGetByUrl();

    renderPage();

    await waitFor(() => expect(screen.getByText("Caso LEG-0001")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Pasar a: En revisión" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pasar a: Cerrado" })).toBeInTheDocument();
  });

  it("cambia de estado al hacer clic en una transición", async () => {
    mockGetByUrl();
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { ...CASE, status: "in_review" } });

    renderPage();

    const button = await screen.findByRole("button", { name: "Pasar a: En revisión" });

    mockGetByUrl({ legalCase: { ...CASE, status: "in_review" } });
    fireEvent.click(button);

    await waitFor(() =>
      expect(apiClient.post).toHaveBeenCalledWith("/modules/legal/cases/case-1/transition/", {
        status: "in_review",
      })
    );
  });

  it("no muestra transiciones cuando el caso está archivado", async () => {
    mockGetByUrl({ legalCase: { ...CASE, status: "archived" } });

    renderPage();

    await waitFor(() => expect(screen.getByText("Este caso llegó a su estado final.")).toBeInTheDocument());
  });

  it("cerrar el caso pide confirmación antes de enviarse", async () => {
    mockGetByUrl();
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { ...CASE, status: "closed" } });
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "Pasar a: Cerrado" }));
    expect(apiClient.post).not.toHaveBeenCalled();
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cerrar caso" }));

    await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith("/modules/legal/cases/case-1/transition/", { status: "closed" }));
  });

  it("muestra cliente y responsable por nombre, y quién registró cada evento", async () => {
    vi.mocked(apiClient.get).mockImplementation((url: string) => {
      if (url === "/modules/legal/cases/case-1/") return Promise.resolve({ data: CASE });
      if (url === "/modules/legal/cases/case-1/events/")
        return Promise.resolve({
          data: { ...EMPTY_PAGE, count: 1, results: [{ id: "ev1", legal_case: "case-1", event_at: "2026-12-10T15:00:00Z", event_type: "Llamada", description: "", created_by_user: "u1", created_by_name: "Laura Admin", created_at: "2026-12-10T15:00:00Z" }] },
        });
      return Promise.resolve({ data: EMPTY_PAGE });
    });
    renderPage();

    expect(await screen.findByText(/Responsable: Marco Abogado/)).toBeInTheDocument();
    expect(screen.getByText(/Rosa Salinas/)).toBeInTheDocument();
    expect(screen.getByText(/Laura Admin/)).toBeInTheDocument();
  });

  it("programa la audiencia enviando la fecha en ISO con zona", async () => {
    mockGetByUrl();
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: {} });
    renderPage();

    fireEvent.change(await screen.findByLabelText("Fecha y hora"), { target: { value: "2026-12-20T10:30" } });
    fireEvent.change(screen.getByLabelText("Lugar"), { target: { value: " Unidad Judicial Norte " } });
    fireEvent.click(screen.getByRole("button", { name: "Programar audiencia" }));

    await waitFor(() =>
      expect(apiClient.post).toHaveBeenCalledWith("/modules/legal/hearings/", {
        legal_case: "case-1",
        scheduled_at: new Date("2026-12-20T10:30").toISOString(),
        location: "Unidad Judicial Norte",
      })
    );
  });

  it("no agrega un evento sin tipo", async () => {
    mockGetByUrl();
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "Agregar evento" }));

    expect(await screen.findByText("Escribe el tipo de evento.")).toBeInTheDocument();
    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it("solo lectura: sin formularios ni cambios de estado", async () => {
    mockGetByUrl();
    renderWithApp(<CaseDetailPage />, { route: "/legal/casos/case-1", path: "/legal/casos/:id", permissions: ["legal:read"] });

    expect(await screen.findByText("No tienes permiso para cambiar el estado del caso.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Pasar a|Agregar evento|Programar audiencia|Agregar tarea/ })).not.toBeInTheDocument();
  });
});
