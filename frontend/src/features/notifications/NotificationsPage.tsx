import { Bell, Check } from "lucide-react";
import { useCallback, useState } from "react";

import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { ResourceView } from "@/components/ui/ResourceView";
import { eventLabel, statusLabel } from "@/features/notifications/labels";
import {
  announceNotificationsChanged,
  countUnreadNotifications,
  listNotifications,
  markNotificationRead,
} from "@/features/notifications/api";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { cn } from "@/lib/cn";
import { errorMessage } from "@/lib/errors";
import type { Notification, NotificationStatus } from "@/types/notification";

const STATUS_STYLE: Record<NotificationStatus, string> = {
  queued: "bg-caution-soft text-caution",
  sent: "bg-status-progress-soft text-status-progress-fg",
  failed: "bg-negative-soft text-negative",
  read: "bg-subtle text-muted",
};

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString("es-EC", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function NotificationsPage() {
  const [page, setPage] = useState(1);
  const [onlyUnread, setOnlyUnread] = useState(false);
  const loader = useCallback(async () => {
    // El total sin leer se pide aparte: contar solo la página visible daba una cifra falsa.
    const [list, unread] = await Promise.all([listNotifications({ page, unread: onlyUnread }), countUnreadNotifications()]);
    return { list, unread };
  }, [page, onlyUnread]);
  const [state, reload] = useAsyncResource(loader);

  const [markingId, setMarkingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  async function markAsRead(notification: Notification) {
    setMarkingId(notification.id);
    setActionError(null);
    try {
      await markNotificationRead(notification.id);
      announceNotificationsChanged();
      reload();
    } catch (error) {
      setActionError(errorMessage(error, "No se pudo marcar la notificación como leída."));
    } finally {
      setMarkingId(null);
    }
  }

  const unreadCount = state.status === "ready" ? state.data.unread : 0;

  return (
    <>
      <PageHeader
        title="Notificaciones"
        description="Avisos de citas, pagos y operaciones de tu empresa."
        actions={
          unreadCount > 0 && (
            <span className="rounded-full bg-brand-soft px-3 py-1 text-sm font-semibold text-brand" aria-label={`${unreadCount} notificaciones sin leer`}>
              {unreadCount} sin leer
            </span>
          )
        }
      />

      <div role="group" aria-label="Mostrar" className="mb-4 inline-flex rounded-xl border border-line bg-subtle p-1">
        {[
          { value: false, label: "Todas" },
          { value: true, label: "Sin leer" },
        ].map((option) => (
          <button
            key={option.label}
            type="button"
            aria-pressed={onlyUnread === option.value}
            onClick={() => {
              setPage(1);
              setOnlyUnread(option.value);
            }}
            className={cn(
              "min-h-8 rounded-lg border-0 px-3 py-1 text-sm font-medium shadow-none",
              onlyUnread === option.value ? "bg-surface text-ink shadow-card hover:bg-surface" : "bg-transparent text-muted hover:text-ink"
            )}
          >
            {option.label}
          </button>
        ))}
      </div>

      {actionError && (
        <p role="alert" className="form-error mb-4">
          {actionError}
        </p>
      )}

      <ResourceView state={state} errorTitle="No se pudo cargar el centro de notificaciones" onRetry={reload} skeletonClassName="h-80">
        {({ list }) =>
          list.results.length === 0 ? (
            <EmptyState
              icon={Bell}
              title={onlyUnread ? "No tienes notificaciones sin leer." : "No tienes notificaciones todavía."}
            />
          ) : (
            <>
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {list.results.map((notification) => {
                  const unread = notification.status !== "read";
                  return (
                    <li
                      key={notification.id}
                      className={cn(
                        "flex flex-col gap-2 rounded-card border bg-surface p-4 shadow-card",
                        unread ? "border-brand border-l-4" : "border-line"
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="m-0 font-semibold text-ink">{eventLabel(notification.event_code)}</p>
                        <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", STATUS_STYLE[notification.status])}>
                          {statusLabel(notification.status)}
                        </span>
                      </div>
                      {notification.subject && <p className="m-0 text-sm font-medium text-ink">{notification.subject}</p>}
                      {notification.body && <p className="m-0 text-sm text-muted">{notification.body}</p>}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <time dateTime={notification.created_at} className="text-xs text-muted">
                          {formatDateTime(notification.created_at)}
                        </time>
                        {unread && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => void markAsRead(notification)}
                            disabled={markingId === notification.id}
                            aria-label={`Marcar como leída: ${eventLabel(notification.event_code)}`}
                          >
                            <Check className="size-4" aria-hidden="true" />
                            Marcar como leída
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
              <Pagination page={page} count={list.count} onPageChange={setPage} itemsLabel="notificaciones" />
            </>
          )
        }
      </ResourceView>
    </>
  );
}
