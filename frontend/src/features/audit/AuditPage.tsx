import { Download, ShieldCheck } from "lucide-react";
import { type FormEvent, useCallback, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { ResourceView } from "@/components/ui/ResourceView";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { exportAuditLogs, getAuditFacets, listAuditLogs } from "@/features/audit/api";
import { ACTION_TONE, describeChanges, entityTypeLabel } from "@/features/audit/auditLabels";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { errorMessage, shortRequestId } from "@/lib/errors";
import type { AuditFacets, AuditFilters, AuditLogEntry } from "@/types/audit";

const EMPTY_FACETS: AuditFacets = { entity_types: [], actions: [], users: [] };

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString("es-EC", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function normalize(filters: AuditFilters): AuditFilters {
  const requestId = filters.request_id?.trim().toUpperCase();
  return { ...filters, request_id: requestId || undefined };
}

export function AuditPage() {
  const [searchParams] = useSearchParams();
  const initial: AuditFilters = { request_id: searchParams.get("request_id") ?? undefined };
  const [draft, setDraft] = useState<AuditFilters>(initial);
  const [applied, setApplied] = useState<AuditFilters>(initial);
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const listLoader = useCallback(() => listAuditLogs(applied, page), [applied, page]);
  const [state, reload] = useAsyncResource(listLoader);
  const facetsLoader = useCallback(() => getAuditFacets(), []);
  const [facetsState] = useAsyncResource(facetsLoader);
  const facets = facetsState.status === "ready" ? facetsState.data : EMPTY_FACETS;

  function update(field: keyof AuditFilters, value: string) {
    setDraft((current) => ({ ...current, [field]: value || undefined }));
  }

  function applyFilters(event: FormEvent) {
    event.preventDefault();
    const next = normalize(draft);
    setDraft(next);
    setApplied(next);
    setPage(1);
  }

  function clearFilters() {
    setDraft({});
    setApplied({});
    setPage(1);
  }

  async function exportCsv() {
    setExporting(true);
    setExportError(null);
    try {
      await exportAuditLogs(applied);
    } catch (error) {
      setExportError(errorMessage(error, "No se pudo exportar la auditoría."));
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Auditoría"
        description="Quién hizo qué, cuándo y desde dónde. Los registros no se pueden modificar ni eliminar."
        actions={
          <Button onClick={() => void exportCsv()} disabled={exporting}>
            <Download className="size-4" aria-hidden="true" />
            {exporting ? "Exportando…" : "Exportar CSV"}
          </Button>
        }
      />

      <Card className="mb-6 p-4 sm:p-5">
        <form onSubmit={applyFilters} aria-label="Filtros de auditoría" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
          <Field label="Desde">
            {(control) => (
              <input {...control} type="date" value={draft.date_from ?? ""} onChange={(e) => update("date_from", e.target.value)} />
            )}
          </Field>
          <Field label="Hasta">
            {(control) => (
              <input {...control} type="date" value={draft.date_to ?? ""} onChange={(e) => update("date_to", e.target.value)} />
            )}
          </Field>
          <Field label="Usuario">
            {(control) => (
              <select {...control} value={draft.user ?? ""} onChange={(e) => update("user", e.target.value)}>
                <option value="">Todos</option>
                {facets.users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name || user.email}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Acción">
            {(control) => (
              <select {...control} value={draft.action ?? ""} onChange={(e) => update("action", e.target.value)}>
                <option value="">Todas</option>
                {facets.actions.map((action) => (
                  <option key={action.value} value={action.value}>
                    {action.label}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Tipo de registro">
            {(control) => (
              <select {...control} value={draft.entity_type ?? ""} onChange={(e) => update("entity_type", e.target.value)}>
                <option value="">Todos</option>
                {facets.entity_types.map((type) => (
                  <option key={type} value={type}>
                    {entityTypeLabel(type)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Código de soporte" hint="El que aparece en un mensaje de error.">
            {(control) => (
              <input
                {...control}
                value={draft.request_id ?? ""}
                placeholder="p. ej. 0804F8AC"
                autoComplete="off"
                onChange={(e) => update("request_id", e.target.value)}
              />
            )}
          </Field>
          <div className="flex gap-2 sm:col-span-2 lg:col-span-3 2xl:col-span-6">
            <Button type="submit" variant="primary">
              Filtrar
            </Button>
            <Button type="button" variant="ghost" onClick={clearFilters}>
              Limpiar
            </Button>
          </div>
        </form>
      </Card>

      {exportError && (
        <p role="alert" className="form-error mb-4">
          {exportError}
        </p>
      )}

      <ResourceView state={state} errorTitle="No se pudo cargar la auditoría" onRetry={reload} skeletonClassName="h-96">
        {(data) =>
          data.results.length === 0 ? (
            <EmptyState icon={ShieldCheck} title="No hay registros con estos filtros." />
          ) : (
            <>
              <Table caption="Registro de auditoría">
                <thead>
                  <tr>
                    <Th>Fecha y hora</Th>
                    <Th>Usuario</Th>
                    <Th>Acción</Th>
                    <Th>Registro</Th>
                    <Th>Detalle</Th>
                    <Th>Origen</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.results.map((entry) => (
                    <AuditRow key={entry.id} entry={entry} />
                  ))}
                </tbody>
              </Table>
              <Pagination page={page} count={data.count} onPageChange={setPage} itemsLabel="registros" />
            </>
          )
        }
      </ResourceView>
    </>
  );
}

function AuditRow({ entry }: { entry: AuditLogEntry }) {
  const lines = describeChanges(entry.changes);
  return (
    <Tr>
      <Td className="whitespace-nowrap text-muted">
        <time dateTime={entry.created_at}>{formatDateTime(entry.created_at)}</time>
      </Td>
      <Td>
        {entry.user ? (
          <div className="flex flex-col">
            <span className="font-medium">{entry.user_name || entry.user_email}</span>
            {entry.user_name && <span className="text-xs text-muted">{entry.user_email}</span>}
          </div>
        ) : (
          <span className="text-muted">Sin sesión</span>
        )}
      </Td>
      <Td>
        <StatusBadge label={entry.action_label} tone={ACTION_TONE[entry.action] ?? "neutral"} />
      </Td>
      <Td>
        <div className="flex flex-col">
          <span className="font-medium">{entityTypeLabel(entry.entity_type)}</span>
          {entry.entity_label && <span className="text-xs text-muted">{entry.entity_label}</span>}
        </div>
      </Td>
      <Td className="min-w-56">
        {lines.length === 0 ? (
          <span className="text-muted">—</span>
        ) : lines.length <= 2 ? (
          <ul className="m-0 list-none p-0 text-sm">
            {lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : (
          <details>
            <summary className="cursor-pointer text-sm">{lines.length} cambios</summary>
            <ul className="m-0 mt-1 list-none p-0 text-sm">
              {lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </details>
        )}
      </Td>
      <Td className="whitespace-nowrap text-xs text-muted">
        <div className="flex flex-col">
          {entry.ip_address && <span>IP {entry.ip_address}</span>}
          {entry.correlation_id && <span className="font-mono">{shortRequestId(entry.correlation_id)}</span>}
        </div>
      </Td>
    </Tr>
  );
}
