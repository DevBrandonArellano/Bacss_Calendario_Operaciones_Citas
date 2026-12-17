import { CalendarOff, Plus, Trash2 } from "lucide-react";
import { useCallback, useState } from "react";

import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ResourceView } from "@/components/ui/ResourceView";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { formatDateEs, parseISODate, weekdayLabel } from "@/lib/dates";
import { errorMessage } from "@/lib/errors";
import { createBlock, deleteBlock, listAllBlocks } from "@/features/scheduling/api";
import { BlockDialog } from "@/features/scheduling/BlockDialog";
import { ConfirmDeleteDialog } from "@/features/scheduling/ConfirmDeleteDialog";
import { BLOCK_REASON_LABELS, blockScopeLabel, isFullDay, shortTime } from "@/features/scheduling/schedulingRules";
import type { Branch } from "@/types/branch";
import type { AvailabilityBlock, AvailabilityBlockInput } from "@/types/schedule";
import type { Employee } from "@/types/service";

interface BlocksPanelProps {
  branches: Branch[];
  employees: Employee[];
  canWrite: boolean;
  /** «Hoy» en la zona horaria de la empresa (YYYY-MM-DD). */
  today: string;
}

function describeDate(block: AvailabilityBlock): string {
  const day = parseISODate(block.date);
  const time = isFullDay(block) ? "Todo el día" : `${shortTime(block.start_time)} – ${shortTime(block.end_time)}`;
  return `${weekdayLabel(day)} ${formatDateEs(day)} · ${time}`;
}

/** Bloqueos de hoy en adelante: vacaciones, feriados, ausencias y bloqueos manuales. */
export function BlocksPanel({ branches, employees, canWrite, today }: BlocksPanelProps) {
  const loader = useCallback(() => listAllBlocks({ dateFrom: today }), [today]);
  const [state, reload] = useAsyncResource(loader);

  const [creating, setCreating] = useState(false);
  const [toDelete, setToDelete] = useState<AvailabilityBlock | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  function closeDialogs() {
    setCreating(false);
    setToDelete(null);
    setActionError(null);
  }

  async function run(action: () => Promise<unknown>, fallback: string) {
    setBusy(true);
    setActionError(null);
    try {
      await action();
      closeDialogs();
      reload();
    } catch (error) {
      setActionError(errorMessage(error, fallback));
    } finally {
      setBusy(false);
    }
  }

  const newBlockButton = canWrite && (
    <Button variant="primary" size="sm" onClick={() => setCreating(true)}>
      <Plus className="size-4" aria-hidden="true" />
      Nuevo bloqueo
    </Button>
  );

  return (
    <section aria-label="Bloqueos y ausencias" className="flex flex-col gap-3">
      <ResourceView state={state} errorTitle="No se pudieron cargar los bloqueos" onRetry={reload} skeletonClassName="h-64">
        {({ results }) =>
          results.length === 0 ? (
            <EmptyState
              icon={CalendarOff}
              title="No hay bloqueos próximos"
              description="Registra vacaciones, feriados o ausencias para que la agenda no ofrezca esos horarios."
              actions={newBlockButton}
            />
          ) : (
            <>
              {newBlockButton && <div className="flex justify-end">{newBlockButton}</div>}
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {results.map((block) => (
                  <li key={block.id} className="flex flex-wrap items-center gap-3 rounded-card border border-line bg-surface p-4 shadow-card">
                    <div className="min-w-0 flex-1">
                      <p className="m-0 font-semibold text-ink">
                        {BLOCK_REASON_LABELS[block.reason]} · {blockScopeLabel(block, branches, employees)}
                      </p>
                      <p className="m-0 mt-0.5 text-sm text-muted">{describeDate(block)}</p>
                      {block.notes && <p className="m-0 mt-1 text-sm text-ink">{block.notes}</p>}
                    </div>
                    {canWrite && (
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Eliminar bloqueo del ${formatDateEs(parseISODate(block.date))}`}
                        onClick={() => setToDelete(block)}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )
        }
      </ResourceView>

      {creating && (
        <BlockDialog
          branches={branches}
          employees={employees}
          defaultDate={today}
          busy={busy}
          error={actionError}
          onSubmit={(payload: AvailabilityBlockInput) => void run(() => createBlock(payload), "No se pudo guardar el bloqueo.")}
          onClose={closeDialogs}
        />
      )}
      {toDelete && (
        <ConfirmDeleteDialog
          title="Eliminar bloqueo"
          message={`Se eliminará el bloqueo «${BLOCK_REASON_LABELS[toDelete.reason]}» de ${blockScopeLabel(toDelete, branches, employees)} (${describeDate(toDelete)}). Esos horarios volverán a ofrecerse para reservar.`}
          busy={busy}
          error={actionError}
          onConfirm={() => void run(() => deleteBlock(toDelete.id), "No se pudo eliminar el bloqueo.")}
          onClose={closeDialogs}
        />
      )}
    </section>
  );
}
