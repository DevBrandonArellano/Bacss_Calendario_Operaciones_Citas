export interface Schedule {
  id: string;
  branch: string | null;
  employee: string | null;
  /** 0 = lunes ... 6 = domingo (convención de `date.weekday()` del backend). */
  weekday: number;
  start_time: string;
  end_time: string;
  is_break: boolean;
}

export type ScheduleInput = Omit<Schedule, "id">;

export type BlockReason = "vacation" | "holiday" | "manual_block" | "absence";

/** Excepción puntual a un horario: `employee` y `branch` en null = toda la empresa. */
export interface AvailabilityBlock {
  id: string;
  employee: string | null;
  branch: string | null;
  date: string;
  start_time: string;
  end_time: string;
  reason: BlockReason;
  notes: string;
}

export type AvailabilityBlockInput = Omit<AvailabilityBlock, "id">;
