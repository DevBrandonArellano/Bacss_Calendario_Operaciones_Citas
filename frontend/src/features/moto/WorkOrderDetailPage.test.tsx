import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/api/client";
import { WorkOrderDetailPage } from "@/features/moto/WorkOrderDetailPage";
import { renderWithApp } from "@/test-support/renderWithApp";

vi.mock("@/api/client", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  ApiError: class ApiError extends Error {},
}));

const WORK_ORDER = {
  id: "wo-1",
  motorcycle: "moto-1",
  motorcycle_plate: "ABC-123",
  motorcycle_label: "Yamaha FZ",
  customer_name: "Carlos Andrade",
  appointment: null,
  status: "received",
  total: "35.00",
  diagnosis_notes: "Ruido en el motor",
  received_at: "2026-01-01T10:00:00Z",
  delivered_at: null,
  items: [{ id: "i1", item_type: "part", description: "Filtro", quantity: 2, unit_price: "17.50", subtotal: "35.00" }],
};

const WRITE = ["moto:read", "moto:write"];

function renderPage(permissions = WRITE, order: Record<string, unknown> = WORK_ORDER) {
  vi.mocked(apiClient.get).mockResolvedValue({ data: order });
  return renderWithApp(<WorkOrderDetailPage />, { route: "/ordenes-trabajo/wo-1", path: "/ordenes-trabajo/:id", permissions });
}

beforeEach(() => vi.resetAllMocks());

describe("WorkOrderDetailPage", () => {
  it("muestra la moto, el dueño, los ítems con moneda y la siguiente transición válida", async () => {
    renderPage();

    expect(await screen.findByRole("heading", { name: "Orden de ABC-123" })).toBeInTheDocument();
    expect(screen.getByText(/Carlos Andrade/)).toBeInTheDocument();
    expect(screen.getByText("Filtro")).toBeInTheDocument();
    expect(screen.getAllByText(/\$\s?35[.,]00/).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Pasar a: En diagnóstico" })).toBeInTheDocument();
  });

  it("cambia de estado al hacer clic en la transición", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { ...WORK_ORDER, status: "diagnosis" } });
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "Pasar a: En diagnóstico" }));

    await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith("/modules/moto/work-orders/wo-1/transition/", { status: "diagnosis" }));
  });

  it("entregar pide confirmación antes de cerrar la orden", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { ...WORK_ORDER, status: "delivered" } });
    renderPage(WRITE, { ...WORK_ORDER, status: "finished" });

    fireEvent.click(await screen.findByRole("button", { name: "Pasar a: Entregada" }));
    expect(apiClient.post).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("dialog", { name: "Entregar la moto" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Marcar como entregada" }));

    await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith("/modules/moto/work-orders/wo-1/transition/", { status: "delivered" }));
  });

  it("agrega un ítem validado y recarga la orden", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: {} });
    renderPage();
    await screen.findByText("Filtro");

    fireEvent.click(screen.getByRole("button", { name: "Agregar ítem" }));
    expect(await screen.findByText("Describe el repuesto o trabajo.")).toBeInTheDocument();
    expect(apiClient.post).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Tipo"), { target: { value: "labor" } });
    fireEvent.change(screen.getByLabelText("Descripción"), { target: { value: " Ajuste de cadena " } });
    fireEvent.change(screen.getByLabelText("Precio unitario"), { target: { value: "10" } });
    fireEvent.click(screen.getByRole("button", { name: "Agregar ítem" }));

    await waitFor(() =>
      expect(apiClient.post).toHaveBeenCalledWith("/modules/moto/work-orders/wo-1/items/", {
        item_type: "labor",
        description: "Ajuste de cadena",
        quantity: 1,
        unit_price: "10",
      })
    );
    await waitFor(() => expect(apiClient.get).toHaveBeenCalledTimes(2));
  });

  it("una orden entregada no admite ítems ni transiciones", async () => {
    renderPage(WRITE, { ...WORK_ORDER, status: "delivered" });

    expect(await screen.findByText("Esta orden llegó a su estado final.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Agregar ítem" })).not.toBeInTheDocument();
  });

  it("solo lectura: ve el siguiente paso pero no puede cambiarlo ni agregar ítems", async () => {
    renderPage(["moto:read"]);

    expect(await screen.findByText("Siguiente paso: En diagnóstico.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Pasar a/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Agregar ítem" })).not.toBeInTheDocument();
  });
});
