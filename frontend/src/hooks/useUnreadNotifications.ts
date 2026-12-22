import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";

import { NOTIFICATIONS_CHANGED_EVENT, countUnreadNotifications } from "@/features/notifications/api";

/**
 * Notificaciones sin leer del usuario. Se consulta al montar, al cambiar de pantalla y cuando se
 * anuncia un cambio (`announceNotificationsChanged`); no hay polling continuo. `null` significa «desconocido» (error o sin permiso), no «cero».
 */
export function useUnreadNotifications(): number | null {
  const { pathname } = useLocation();
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      countUnreadNotifications()
        .then((value) => {
          if (!cancelled) setCount(value);
        })
        .catch(() => {
          if (!cancelled) setCount(null);
        });
    };
    refresh();
    // Marcar como leída en el centro de notificaciones actualiza la campana sin cambiar de pantalla.
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, refresh);
    return () => {
      cancelled = true;
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, refresh);
    };
  }, [pathname]);

  return count;
}
