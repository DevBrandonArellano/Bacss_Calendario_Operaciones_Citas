import type { ReactNode } from "react";

import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";

interface ConfirmActionDialogProps {
  title: string;
  message: ReactNode;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onClose: () => void;
  confirmLabel?: string;
  busyLabel?: string;
}

/**
 * Confirmación antes de una acción destructiva (heurística de prevención de errores). Muestra el
 * error del servidor dentro del mismo diálogo, para que el usuario vea qué pasó y pueda decidir.
 */
export function ConfirmActionDialog({
  title,
  message,
  busy,
  error,
  onConfirm,
  onClose,
  confirmLabel = "Eliminar",
  busyLabel = "Eliminando...",
}: ConfirmActionDialogProps) {
  return (
    <Dialog
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button variant="danger" onClick={onConfirm} disabled={busy}>
            {busy ? busyLabel : confirmLabel}
          </Button>
        </>
      }
    >
      <p className="m-0 text-sm text-ink">{message}</p>
      {error && (
        <p role="alert" className="form-error mt-3">
          {error}
        </p>
      )}
    </Dialog>
  );
}
