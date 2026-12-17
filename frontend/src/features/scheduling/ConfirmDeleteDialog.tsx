import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";

interface ConfirmDeleteDialogProps {
  title: string;
  message: string;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onClose: () => void;
}

/** Confirmación antes de una acción destructiva (heurística de prevención de errores). */
export function ConfirmDeleteDialog({ title, message, busy, error, onConfirm, onClose }: ConfirmDeleteDialogProps) {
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
            {busy ? "Eliminando..." : "Eliminar"}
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
