import type { Branch } from "@/types/branch";
import type { AvailabilityBlock, BlockReason, Schedule } from "@/types/schedule";
import type { Employee } from "@/types/service";

/** Días en la convención del backend (`date.weekday()`): lunes = 0 ... domingo = 6. */
export const WEEKDAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"] as const;

export const BLOCK_REASON_LABELS: Record<BlockReason, string> = {
  vacation: "Vacaciones",
  holiday: "Feriado",
  manual_block: "Bloqueo manual",
  absence: "Ausencia",
};

/** De quién es un horario semanal: de una sucursal (horario de apertura) o de un profesional. */
export type ScheduleOwner = { kind: "branch" | "employee"; id: string };

export function ownerKey(owner: ScheduleOwner): string {
  return `${owner.kind}:${owner.id}`;
}

export function ownerFromKey(key: string): ScheduleOwner | null {
  const [kind, id] = key.split(":");
  if ((kind === "branch" || kind === "employee") && id) return { kind, id };
  return null;
}

/**
 * Tramos propios de un dueño. Los de sucursal son los que no tienen profesional: un tramo con
 * profesional y sucursal es del profesional (la sucursal solo indica dónde atiende).
 */
export function schedulesOf(schedules: Schedule[], owner: ScheduleOwner): Schedule[] {
  return owner.kind === "employee"
    ? schedules.filter((s) => s.employee === owner.id)
    : schedules.filter((s) => s.employee === null && s.branch === owner.id);
}

export interface WeekdaySchedule {
  weekday: number;
  label: string;
  working: Schedule[];
  breaks: Schedule[];
}

export function schedulesByWeekday(schedules: Schedule[]): WeekdaySchedule[] {
  const byStart = (a: Schedule, b: Schedule) => a.start_time.localeCompare(b.start_time);
  return WEEKDAYS.map((label, weekday) => {
    const ofDay = schedules.filter((s) => s.weekday === weekday).sort(byStart);
    return {
      weekday,
      label,
      working: ofDay.filter((s) => !s.is_break),
      breaks: ofDay.filter((s) => s.is_break),
    };
  });
}

/**
 * El motor de disponibilidad cruza el horario de la sucursal con el del profesional: si el
 * profesional no tiene tramos laborales propios, no se le ofrece ningún hueco para reservar.
 */
export function employeesWithoutSchedule(schedules: Schedule[], employees: Employee[]): Employee[] {
  const withHours = new Set(schedules.filter((s) => !s.is_break && s.employee).map((s) => s.employee));
  return employees.filter((e) => e.is_active && !withHours.has(e.id));
}

/** "09:30:00" → "09:30" (el backend devuelve segundos; la UI no los usa). */
export function shortTime(value: string): string {
  return value.slice(0, 5);
}

/** Valor de un `<input type="time">` listo para la API (DRF acepta HH:MM). */
export function toApiTime(value: string): string {
  return shortTime(value);
}

export function blockScopeLabel(block: AvailabilityBlock, branches: Branch[], employees: Employee[]): string {
  if (block.employee) {
    return employees.find((e) => e.id === block.employee)?.full_name ?? "Profesional no disponible";
  }
  if (block.branch) {
    const branch = branches.find((b) => b.id === block.branch);
    return branch ? `Sucursal ${branch.name}` : "Sucursal no disponible";
  }
  return "Toda la empresa";
}

/** Un bloqueo de 00:00 a 23:59 se presenta como «todo el día». */
export const FULL_DAY = { start: "00:00", end: "23:59" } as const;

export function isFullDay(block: Pick<AvailabilityBlock, "start_time" | "end_time">): boolean {
  return shortTime(block.start_time) === FULL_DAY.start && shortTime(block.end_time) === FULL_DAY.end;
}
