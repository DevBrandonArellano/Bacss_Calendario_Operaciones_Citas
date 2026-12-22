import { fireEvent, screen, waitFor } from "@testing-library/react";
import type { AxiosRequestConfig } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/api/client";
import { NOTIFICATIONS_CHANGED_EVENT } from "@/features/notifications/api";
import { NotificationsPage } from "@/features/notifications/NotificationsPage";
import { renderWithApp } from "@/test-support/renderWithApp";

vi.mock("@/api/client", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  ApiError: class ApiError extends Error {},
}));

const UNREAD_NOTIFICATION = {
  id: "1",
  channel: "internal",
  event_code: "appointment.confirmed",
  status: "sent",
  subject: "Tu cita quedó confirmada",
  body: "Detalle: servicio de corte a las 10:00.",
  payload: {},
  sent_at: "2026-01-01T10:00:00Z",
  read_at: null,
  created_at: "2026-01-01T10:00:00Z",
};

const READ_NOTIFICATION = { ...UNREAD_NOTIFICATION, id: "2", status: "read", event_code: "payment.registered", subject: "Pago recibido", body: "", read_at: "2026-01-02T10:00:00Z" };

function page(results: unknown[], count = results.length) {
  return { data: { count, next: null, previous: null, results } };
}

/** El total sin leer llega con `page_size: 1`; el listado, sin él. */
function mockApi({ list = [UNREAD_NOTIFICATION, READ_NOTIFICATION], unreadTotal = 1, unreadList = [UNREAD_NOTIFICATION] } = {}) {
  vi.mocked(apiClient.get).mockImplementation((_url: string, config?: AxiosRequestConfig) => {
    const params = (config?.params ?? {}) as Record<string, unknown>;
    if (params.page_size === 1) return Promise.resolve(page([], unreadTotal));
    return Promise.resolve(params.unread === "true" ? page(unreadList) : page(list));
  });
}

function listParams() {
  return vi.mocked(apiClient.get).mock.calls.map(([, c]) => (c?.params ?? {}) as Record<string, unknown>).filter((p) => p.page_size !== 1);
}

describe("NotificationsPage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockApi();
  });

  it("muestra las notificaciones y el total sin leer de todas las páginas, no solo de la visible", async () => {
    mockApi({ unreadTotal: 37 });
    renderWithApp(<NotificationsPage />);

    expect(await screen.findByText("Cita confirmada")).toBeInTheDocument();
    expect(screen.getByText("Tu cita quedó confirmada")).toBeInTheDocument();
    expect(screen.getByText("37 sin leer")).toBeInTheDocument();
  });

  it("muestra un mensaje cuando no hay notificaciones", async () => {
    mockApi({ list: [], unreadTotal: 0 });
    renderWithApp(<NotificationsPage />);

    expect(await screen.findByText("No tienes notificaciones todavía.")).toBeInTheDocument();
    expect(screen.queryByText(/sin leer$/)).not.toBeInTheDocument();
  });

  it("el filtro «Sin leer» pide solo las no leídas al servidor", async () => {
    renderWithApp(<NotificationsPage />);
    await screen.findByText("Cita confirmada");

    fireEvent.click(screen.getByRole("button", { name: "Sin leer" }));

    await waitFor(() => expect(listParams()[listParams().length - 1]).toMatchObject({ unread: "true", page: 1 }));
    expect(screen.getByRole("button", { name: "Sin leer" })).toHaveAttribute("aria-pressed", "true");
  });

  it("marca como leída, recarga y avisa a la campana de la barra superior", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { ...UNREAD_NOTIFICATION, status: "read" } });
    const announced = vi.fn();
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, announced);
    renderWithApp(<NotificationsPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Marcar como leída: Cita confirmada" }));

    await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith("/notifications/1/read/"));
    await waitFor(() => expect(announced).toHaveBeenCalledTimes(1));
    window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, announced);
  });

  it("solo las no leídas ofrecen «Marcar como leída»", async () => {
    renderWithApp(<NotificationsPage />);
    await screen.findByText("Cita confirmada");

    expect(screen.getAllByRole("button", { name: /Marcar como leída/ })).toHaveLength(1);
  });
});
