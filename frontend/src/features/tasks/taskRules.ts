import { toISODate } from "@/lib/dates";
import type { Task } from "@/types/task";

const CLOSED_STATUSES: Task["status"][] = ["completed", "cancelled"];

export function isOpen(task: Task): boolean {
  return !CLOSED_STATUSES.includes(task.status);
}

/** Vencida = abierta y con fecha límite anterior a hoy (fecha local). */
export function isOverdue(task: Task, today: string = toISODate(new Date())): boolean {
  return isOpen(task) && task.due_date !== null && task.due_date < today;
}
