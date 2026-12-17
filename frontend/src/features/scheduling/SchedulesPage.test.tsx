import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { AxiosRequestConfig } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, apiClient } from "@/api/client";
import { SchedulesPage } from "@/features/scheduling/SchedulesPage";
import { nowInTimeZone } from "@/lib/businessTime";
import { renderWithApp } from "@/test-support/renderWithApp";
import type { AvailabilityBlock, Schedule } from "@/types/schedule";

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

const TODAY = nowInTimeZone("America/Guayaquil").date;
const WRITE = ["scheduling:read", "scheduling:write"];
const READ_ONLY = ["scheduling:read"];

const BRANCHES = [{ id: "b1", name: "Norte", address: "", phone: "", timezone_override: "", is_active: true }];
const EMPLOYEES = [
  { id: "e1", user: null, branch: "b1", first_name: "Ana", last_name: "P", full_name: "Ana Prof", specialty: "", is_active: true, services: [] },
  { id: "e2", user: null, branch: "b1", first_name: "Luis", last_name: "P", full_name: "Luis Prof", specialty: "", is_active: true, services: [] },
];

function schedule(overrides: Partial<Schedule>): Schedule {
  return { id: "s", branch: "b1", employee: null, weekday: 0, start_time: "09:00:00", end_time: "17:00:00", is_break: false, ...overrides };
}

const SCHEDULES: Schedule[] = [
  schedule({ id: "branch-mon" }),
  schedule({ id: "branch-lunch", start_time: "13:00:00", end_time: "14:00:00", is_break: true }),
  schedule({ id: "ana-mon", employee: "e1", start_time: "10:00:00", end_time: "18:00:00" }),
];

const BLOCK: AvailabilityBlock = {
  id: "k1",
  employee: "e1",
  branch: null,
  date: TODAY,
  start_time: "00:00:00",
  end_time: "23:59:00",
  reason: "vacation",
  notes: "Viaje familiar",
};

function page<T>(results: T[]) {
  return { data: { count: results.length, next: null, previous: null, results } };
}

interface Scenario {
  schedules?: Schedule[];
  blocks?: AvailabilityBlock[];
  schedulesError?: unknown;
}

function mockApi({ schedules = SCHEDULES, blocks = [BLOCK], schedulesError }: Scenario = {}) {
  vi.mocked(apiClient.get).mockImplementation((url: string, config?: AxiosRequestConfig) => {
    void config;
    if (url === "/branches/") return Promise.resolve(page(BRANCHES));
    if (url === "/employees/") return Promise.resolve(page(EMPLOYEES));
    if (url === "/schedules/") return schedulesError ? Promise.reject(schedulesError) : Promise.resolve(page(schedules));
    if (url === "/availability-blocks/") return Promise.resolve(page(blocks));
    return Promise.reject(new Error(`URL no simulada: ${url}`));
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  mockApi();
});

describe("SchedulesPage · horario semanal", () => {
  it("muestra el horario de la sucursal por día, con descansos y días cerrados", async () => {
    renderWithApp(<SchedulesPage />, { route: "/horarios", permissions: WRITE });

    const week = await screen.findByRole("region", { name: /Horario semanal de la sucursal Norte/ });
    const monday = within(week).getByText("Lunes").closest("li") as HTMLElement;
    expect(within(monday).getByText("09:00 – 17:00")).toBeInTheDocument();
    expect(within(monday).getByText("Descanso 13:00 – 14:00")).toBeInTheDocument();
    const tuesday = within(week).getByText("Martes").closest("li") as HTMLElement;
    expect(within(tuesday).getByText("Cerrado · sin horario")).toBeInTheDocument();
  });

  it("no repite «sucursal» si el nombre ya la incluye", async () => {
    vi.mocked(apiClient.get).mockImplementation((url: string) => {
      if (url === "/branches/") return Promise.resolve(page([{ ...BRANCHES[0], name: "Sucursal Norte" }]));
      if (url === "/employees/") return Promise.resolve(page(EMPLOYEES));
      return Promise.resolve(page(url === "/schedules/" ? SCHEDULES : []));
    });
    renderWithApp(<SchedulesPage />, { route: "/horarios", permissions: WRITE });

    expect(await screen.findByRole("region", { name: "Horario semanal de Sucursal Norte" })).toBeInTheDocument();
  });

  it("preselecciona el profesional del enlace «Horario» (?de=employee:<id>)", async () => {
    renderWithApp(<SchedulesPage />, { route: "/horarios?de=employee:e1", permissions: WRITE });

    const week = await screen.findByRole("region", { name: "Horario semanal de Ana Prof" });
    expect(within(week).getByText("10:00 – 18:00")).toBeInTheDocument();
  });

  it("ignora un enlace a un profesional que no existe", async () => {
    renderWithApp(<SchedulesPage />, { route: "/horarios?de=employee:zz", permissions: WRITE });

    expect(await screen.findByRole("region", { name: /Horario semanal de la sucursal Norte/ })).toBeInTheDocument();
  });

  it("avisa qué profesionales no recibirán citas por no tener horario y permite ir a su horario", async () => {
    renderWithApp(<SchedulesPage />, { route: "/horarios", permissions: WRITE });

    const notice = await screen.findByText("1 profesional no recibirá citas");
    const box = notice.closest("[role=status]") as HTMLElement;
    fireEvent.click(within(box).getByRole("button", { name: "Luis Prof" }));

    expect(await screen.findByRole("region", { name: "Horario semanal de Luis Prof" })).toBeInTheDocument();
  });

  it("crea un tramo para el profesional elegido y recarga", async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ data: schedule({ id: "nuevo", employee: "e2" }) });
    renderWithApp(<SchedulesPage />, { route: "/horarios", permissions: WRITE });

    fireEvent.change(await screen.findByLabelText("Horario de"), { target: { value: "employee:e2" } });
    fireEvent.click(screen.getByRole("button", { name: "Añadir tramo" }));
    const dialog = await screen.findByRole("dialog", { name: "Añadir tramo" });
    fireEvent.change(within(dialog).getByLabelText("Día"), { target: { value: "2" } });
    fireEvent.change(within(dialog).getByLabelText("Desde"), { target: { value: "08:00" } });
    fireEvent.change(within(dialog).getByLabelText("Hasta"), { target: { value: "12:30" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar" }));

    await waitFor(() =>
      expect(apiClient.post).toHaveBeenCalledWith("/schedules/", {
        branch: null,
        employee: "e2",
        weekday: 2,
        start_time: "08:00",
        end_time: "12:30",
        is_break: false,
      })
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const scheduleLoads = vi.mocked(apiClient.get).mock.calls.filter(([url]) => url === "/schedules/");
    expect(scheduleLoads.length).toBeGreaterThanOrEqual(2);
  });

  it("no envía un rango con fin anterior al inicio", async () => {
    renderWithApp(<SchedulesPage />, { route: "/horarios", permissions: WRITE });

    fireEvent.click(await screen.findByRole("button", { name: "Añadir tramo" }));
    const dialog = await screen.findByRole("dialog", { name: "Añadir tramo" });
    fireEvent.change(within(dialog).getByLabelText("Hasta"), { target: { value: "08:00" } });

    expect(within(dialog).getByText("La hora de fin debe ser posterior a la de inicio.")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Guardar" })).toBeDisabled();
  });

  it("muestra el mensaje del servidor si el tramo se cruza con otro", async () => {
    vi.mocked(apiClient.post).mockRejectedValue(new ApiError({ message: "Ya existe un horario que se cruza con ese rango ese día." } as never, 400));
    renderWithApp(<SchedulesPage />, { route: "/horarios", permissions: WRITE });

    fireEvent.click(await screen.findByRole("button", { name: "Añadir tramo" }));
    const dialog = await screen.findByRole("dialog", { name: "Añadir tramo" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Ya existe un horario que se cruza con ese rango ese día.");
  });

  it("edita un tramo existente con PATCH", async () => {
    vi.mocked(apiClient.patch).mockResolvedValue({ data: schedule({ id: "branch-mon", end_time: "18:00:00" }) });
    renderWithApp(<SchedulesPage />, { route: "/horarios", permissions: WRITE });

    fireEvent.click(await screen.findByRole("button", { name: "Editar 09:00 – 17:00" }));
    const dialog = await screen.findByRole("dialog", { name: "Editar tramo" });
    expect(within(dialog).getByLabelText("Desde")).toHaveValue("09:00");
    fireEvent.change(within(dialog).getByLabelText("Hasta"), { target: { value: "18:00" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar" }));

    await waitFor(() =>
      expect(apiClient.patch).toHaveBeenCalledWith("/schedules/branch-mon/", {
        weekday: 0,
        start_time: "09:00",
        end_time: "18:00",
        is_break: false,
      })
    );
  });

  it("elimina un tramo solo tras confirmar", async () => {
    vi.mocked(apiClient.delete).mockResolvedValue({ data: null });
    renderWithApp(<SchedulesPage />, { route: "/horarios", permissions: WRITE });

    fireEvent.click(await screen.findByRole("button", { name: "Eliminar Descanso 13:00 – 14:00" }));
    const dialog = await screen.findByRole("dialog", { name: "Eliminar tramo" });
    expect(apiClient.delete).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Eliminar" }));

    await waitFor(() => expect(apiClient.delete).toHaveBeenCalledWith("/schedules/branch-lunch/"));
  });

  it("sin permiso de escritura muestra el horario sin acciones de edición", async () => {
    renderWithApp(<SchedulesPage />, { route: "/horarios", permissions: READ_ONLY });

    await screen.findByText("09:00 – 17:00");
    expect(screen.queryByRole("button", { name: "Añadir tramo" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Editar/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Eliminar/ })).not.toBeInTheDocument();
  });

  it("un error de red al cargar horarios se muestra como error con reintento, no como «cerrado»", async () => {
    mockApi({ schedulesError: new Error("Network Error") });
    renderWithApp(<SchedulesPage />, { route: "/horarios", permissions: WRITE });

    expect(await screen.findByText("No se pudieron cargar los horarios")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
    expect(screen.queryByText("Cerrado · sin horario")).not.toBeInTheDocument();
  });
});

describe("SchedulesPage · bloqueos", () => {
  it("lista los bloqueos desde hoy con motivo, a quién aplica y notas", async () => {
    renderWithApp(<SchedulesPage />, { route: "/horarios?vista=bloqueos", permissions: WRITE });

    expect(await screen.findByText("Vacaciones · Ana Prof")).toBeInTheDocument();
    expect(screen.getByText(/Todo el día/)).toBeInTheDocument();
    expect(screen.getByText("Viaje familiar")).toBeInTheDocument();
    const call = vi.mocked(apiClient.get).mock.calls.find(([url]) => url === "/availability-blocks/");
    expect(call?.[1]?.params).toMatchObject({ date__gte: TODAY });
  });

  it("crea un bloqueo de todo el día para toda la empresa", async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ data: { ...BLOCK, id: "k2" } });
    mockApi({ blocks: [] });
    renderWithApp(<SchedulesPage />, { route: "/horarios?vista=bloqueos", permissions: WRITE });

    fireEvent.click(await screen.findByRole("button", { name: "Nuevo bloqueo" }));
    const dialog = await screen.findByRole("dialog", { name: "Nuevo bloqueo" });
    fireEvent.change(within(dialog).getByLabelText("Motivo"), { target: { value: "holiday" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar bloqueo" }));

    await waitFor(() =>
      expect(apiClient.post).toHaveBeenCalledWith("/availability-blocks/", {
        branch: null,
        employee: null,
        date: TODAY,
        start_time: "00:00",
        end_time: "23:59",
        reason: "holiday",
        notes: "",
      })
    );
  });

  it("crea un bloqueo parcial para un profesional", async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ data: BLOCK });
    renderWithApp(<SchedulesPage />, { route: "/horarios?vista=bloqueos", permissions: WRITE });

    fireEvent.click(await screen.findByRole("button", { name: "Nuevo bloqueo" }));
    const dialog = await screen.findByRole("dialog", { name: "Nuevo bloqueo" });
    fireEvent.change(within(dialog).getByLabelText("Aplica a"), { target: { value: "employee:e2" } });
    fireEvent.click(within(dialog).getByLabelText("Todo el día"));
    fireEvent.change(within(dialog).getByLabelText("Motivo"), { target: { value: "absence" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar bloqueo" }));

    await waitFor(() =>
      expect(apiClient.post).toHaveBeenCalledWith(
        "/availability-blocks/",
        expect.objectContaining({ employee: "e2", branch: null, start_time: "09:00", end_time: "13:00", reason: "absence" })
      )
    );
  });

  it("elimina un bloqueo tras confirmar", async () => {
    vi.mocked(apiClient.delete).mockResolvedValue({ data: null });
    renderWithApp(<SchedulesPage />, { route: "/horarios?vista=bloqueos", permissions: WRITE });

    fireEvent.click(await screen.findByRole("button", { name: /^Eliminar bloqueo del/ }));
    const dialog = await screen.findByRole("dialog", { name: "Eliminar bloqueo" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Eliminar" }));

    await waitFor(() => expect(apiClient.delete).toHaveBeenCalledWith("/availability-blocks/k1/"));
  });

  it("sin bloqueos y sin permiso muestra el estado vacío sin botón de crear", async () => {
    mockApi({ blocks: [] });
    renderWithApp(<SchedulesPage />, { route: "/horarios?vista=bloqueos", permissions: READ_ONLY });

    expect(await screen.findByText("No hay bloqueos próximos")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Nuevo bloqueo" })).not.toBeInTheDocument();
  });
});
