import { apiClient } from "@/api/client";
import type { Paginated } from "@/types/api";
import type { Notification } from "@/types/notification";

export interface NotificationListParams {
  page?: number;
  /** Solo las no leídas (`?unread=true` en el backend). */
  unread?: boolean;
}

/** Evento de ventana para que la campana de la barra superior recalcule su contador. */
export const NOTIFICATIONS_CHANGED_EVENT = "notifications:changed";

export function announceNotificationsChanged(): void {
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
}

export async function listNotifications(
  params: NotificationListParams = {}
): Promise<Paginated<Notification>> {
  const { unread, ...rest } = params;
  const response = await apiClient.get<Paginated<Notification>>("/notifications/", {
    params: unread ? { ...rest, unread: "true" } : rest,
  });
  return response.data;
}

export async function markNotificationRead(id: string): Promise<Notification> {
  const response = await apiClient.post<Notification>(`/notifications/${id}/read/`);
  return response.data;
}

/** Cantidad de notificaciones sin leer del usuario en sesión (pide 1 resultado y usa `count`). */
export async function countUnreadNotifications(): Promise<number> {
  const response = await apiClient.get<Paginated<Notification>>("/notifications/", {
    params: { unread: "true", page_size: 1 },
  });
  return response.data.count;
}
