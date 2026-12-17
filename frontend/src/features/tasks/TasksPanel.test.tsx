import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/api/client";
import { TasksPanel } from "@/features/tasks/TasksPanel";
import { renderWithApp } from "@/test-support/renderWithApp";

vi.mock("@/api/client", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  ApiError: class ApiError extends Error {},
}));

const TASK = {
  id: "task-1",
  owner_type: "customer",
  owner_id: "cust-1",
  title: "Llamar al cliente",
  description: "",
  assigned_to_user: null,
  due_date: "2020-02-01",
  priority: "medium",
  status: "pending",
  created_at: "2020-01-01T10:00:00Z",
};

function page(results: unknown[]) {
  return { data: { count: results.length, next: null, previous: null, results } };
}

const WRITE = ["customers:read", "customers:write"];

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(apiClient.get).mockResolvedValue(page([TASK]));
});

describe("TasksPanel", () => {
  it("muestra las tareas y marca las vencidas", async () => {
    renderWithApp(<TasksPanel ownerType="customer" ownerId="cust-1" />, { permissions: WRITE });

    expect(await screen.findByText("Llamar al cliente")).toBeInTheDocument();
    expect(screen.getByText(/Venció el/)).toBeInTheDocument();
    expect(apiClient.get).toHaveBeenCalledWith("/tasks/", { params: { owner_type: "customer", owner_id: "cust-1" } });
  });

  it("marca una tarea como completada y recarga", async () => {
    vi.mocked(apiClient.patch).mockResolvedValueOnce({ data: { ...TASK, status: "completed" } });
    renderWithApp(<TasksPanel ownerType="customer" ownerId="cust-1" />, { permissions: WRITE });

    fireEvent.click(await screen.findByRole("button", { name: "Marcar completada: Llamar al cliente" }));

    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledWith("/tasks/task-1/", { status: "completed" }));
    await waitFor(() => expect(apiClient.get).toHaveBeenCalledTimes(2));
  });

  it("agrega una tarea con el título recortado y sin fecha", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: TASK });
    renderWithApp(<TasksPanel ownerType="customer" ownerId="cust-1" />, { permissions: WRITE });
    await screen.findByText("Llamar al cliente");

    fireEvent.change(screen.getByLabelText("Título"), { target: { value: "  Enviar cotización " } });
    fireEvent.click(screen.getByRole("button", { name: "Agregar tarea" }));

    await waitFor(() =>
      expect(apiClient.post).toHaveBeenCalledWith("/tasks/", { owner_type: "customer", owner_id: "cust-1", title: "Enviar cotización", due_date: null })
    );
  });

  it("no agrega una tarea sin título", async () => {
    renderWithApp(<TasksPanel ownerType="customer" ownerId="cust-1" />, { permissions: WRITE });
    await screen.findByText("Llamar al cliente");

    fireEvent.click(screen.getByRole("button", { name: "Agregar tarea" }));

    expect(await screen.findByText("Escribe qué hay que hacer.")).toBeInTheDocument();
    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it("muestra un mensaje cuando no hay tareas", async () => {
    vi.mocked(apiClient.get).mockResolvedValue(page([]));
    renderWithApp(<TasksPanel ownerType="customer" ownerId="cust-1" />, { permissions: WRITE });

    expect(await screen.findByText("Sin tareas todavía.")).toBeInTheDocument();
  });

  it("solo lectura: ve las tareas pero no puede agregar ni completar", async () => {
    renderWithApp(<TasksPanel ownerType="customer" ownerId="cust-1" />, { permissions: ["customers:read"] });

    await screen.findByText("Llamar al cliente");
    expect(screen.queryByRole("button", { name: /Marcar completada/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Agregar tarea" })).not.toBeInTheDocument();
  });
});
