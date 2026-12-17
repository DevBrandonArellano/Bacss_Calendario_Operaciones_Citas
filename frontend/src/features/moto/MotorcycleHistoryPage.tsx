import { ClipboardList, Pencil, Plus, Wrench } from "lucide-react";
import { useCallback, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";

import { BackLink } from "@/components/ui/BackLink";
import { Button } from "@/components/ui/Button";
import { buttonStyles } from "@/components/ui/buttonStyles";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { ResourceView } from "@/components/ui/ResourceView";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { useAuth } from "@/features/auth/useAuth";
import { addMotorcycleHistory, getMotorcycle, listMotorcycleHistory, listWorkOrders } from "@/features/moto/api";
import { WORK_ORDER_STATUS_TONE, validateHistoryEntry, type HistoryEntryErrors, type HistoryEntryForm } from "@/features/moto/motoRules";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { formatDateEs, parseISODate, toISODate } from "@/lib/dates";
import { errorMessage } from "@/lib/errors";
import { formatCurrency } from "@/lib/format";
import { WORK_ORDER_STATUS_LABELS, type Motorcycle } from "@/types/moto";

const EMPTY_ENTRY: HistoryEntryForm = { service_date: "", mileage: "", service_description: "", diagnosis: "", cost: "" };

export function MotorcycleHistoryPage() {
  const { id = "" } = useParams<{ id: string }>();
  const loader = useCallback(() => getMotorcycle(id), [id]);
  const [state, reload] = useAsyncResource(loader);

  return (
    <>
      <BackLink to="/motos" label="Volver a motos" />
      <ResourceView state={state} errorTitle="No se pudo cargar la moto" onRetry={reload} skeletonClassName="h-96">
        {(motorcycle) => <MotorcycleHistory motorcycle={motorcycle} />}
      </ResourceView>
    </>
  );
}

function MotorcycleHistory({ motorcycle }: { motorcycle: Motorcycle }) {
  const { can, organization } = useAuth();
  const canWrite = can("moto:write");
  const currency = organization?.currency;

  const historyLoader = useCallback(() => listMotorcycleHistory(motorcycle.id), [motorcycle.id]);
  const [history, reloadHistory] = useAsyncResource(historyLoader);
  const ordersLoader = useCallback(() => listWorkOrders({ motorcycle: motorcycle.id }), [motorcycle.id]);
  const [orders, reloadOrders] = useAsyncResource(ordersLoader);

  const newOrderLink = `/ordenes-trabajo?motorcycle=${motorcycle.id}&motorcycleLabel=${encodeURIComponent(`${motorcycle.plate} · ${motorcycle.brand} ${motorcycle.model}`)}`;

  return (
    <>
      <PageHeader
        title={motorcycle.plate}
        description={
          <>
            {motorcycle.brand} {motorcycle.model}
            {motorcycle.year ? ` · ${motorcycle.year}` : ""} · {motorcycle.mileage.toLocaleString("es-EC")} km · Dueño:{" "}
            <Link to={`/clientes/${motorcycle.customer}/historial`} className="font-medium text-brand underline-offset-2 hover:underline">
              {motorcycle.customer_name}
            </Link>
          </>
        }
        actions={
          canWrite && (
            <>
              <Link to={`/motos/${motorcycle.id}/editar`} className={buttonStyles()}>
                <Pencil className="size-4" aria-hidden="true" />
                Editar
              </Link>
              <Link to={newOrderLink} className={buttonStyles({ variant: "primary" })}>
                <Plus className="size-4" aria-hidden="true" />
                Nueva orden de trabajo
              </Link>
            </>
          )
        }
      />

      <div className="flex flex-col gap-6">
        <Card>
          <h2 className="m-0 mb-4 flex items-center gap-2 text-lg font-semibold text-ink">
            <Wrench className="size-5 text-muted" aria-hidden="true" />
            Órdenes de trabajo
          </h2>
          <ResourceView state={orders} errorTitle="No se pudieron cargar las órdenes" onRetry={reloadOrders} skeletonClassName="h-24">
            {(data) =>
              data.results.length === 0 ? (
                <p className="m-0 text-sm text-muted">Esta moto no tiene órdenes de trabajo.</p>
              ) : (
                <Table caption={`Órdenes de trabajo de ${motorcycle.plate}`}>
                  <thead>
                    <tr>
                      <Th>Recibida</Th>
                      <Th>Estado</Th>
                      <Th className="text-right">Total</Th>
                      <Th className="text-right">Detalle</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.results.map((order) => (
                      <Tr key={order.id}>
                        <Td className="whitespace-nowrap">{new Date(order.received_at).toLocaleDateString("es-EC")}</Td>
                        <Td>
                          <StatusBadge label={WORK_ORDER_STATUS_LABELS[order.status]} tone={WORK_ORDER_STATUS_TONE[order.status]} />
                        </Td>
                        <Td className="text-right tabular-nums">{formatCurrency(order.total, currency)}</Td>
                        <Td className="text-right">
                          <Link to={`/ordenes-trabajo/${order.id}`} className={buttonStyles({ variant: "ghost", size: "sm" })}>
                            Ver orden
                          </Link>
                        </Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              )
            }
          </ResourceView>
        </Card>

        <Card>
          <h2 className="m-0 mb-4 flex items-center gap-2 text-lg font-semibold text-ink">
            <ClipboardList className="size-5 text-muted" aria-hidden="true" />
            Historial de servicios
          </h2>
          <ResourceView state={history} errorTitle="No se pudo cargar el historial" onRetry={reloadHistory} skeletonClassName="h-24">
            {(data) =>
              data.results.length === 0 ? (
                <p className="m-0 text-sm text-muted">Sin entradas de historial todavía.</p>
              ) : (
                <ol className="m-0 flex list-none flex-col divide-y divide-line p-0">
                  {data.results.map((entry) => (
                    <li key={entry.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
                      <div className="min-w-0">
                        <p className="m-0 font-semibold text-ink">{entry.service_description}</p>
                        <p className="m-0 text-sm text-muted">
                          {entry.mileage.toLocaleString("es-EC")} km · {entry.diagnosis || "Sin diagnóstico registrado"}
                        </p>
                      </div>
                      <div className="text-right text-sm">
                        <p className="m-0 font-medium text-ink">{formatDateEs(parseISODate(entry.service_date))}</p>
                        {Number(entry.cost) > 0 && <p className="m-0 tabular-nums text-muted">{formatCurrency(entry.cost, currency)}</p>}
                      </div>
                    </li>
                  ))}
                </ol>
              )
            }
          </ResourceView>
          {canWrite && <HistoryEntryFormCard motorcycleId={motorcycle.id} onAdded={reloadHistory} />}
        </Card>
      </div>
    </>
  );
}

function HistoryEntryFormCard({ motorcycleId, onAdded }: { motorcycleId: string; onAdded: () => void }) {
  const [form, setForm] = useState<HistoryEntryForm>(EMPTY_ENTRY);
  const [errors, setErrors] = useState<HistoryEntryErrors>({});
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  function update(field: keyof HistoryEntryForm, value: string) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const found = validateHistoryEntry(form, toISODate(new Date()));
    setErrors(found);
    if (Object.keys(found).length > 0 || saving) return;
    setSaving(true);
    setServerError(null);
    try {
      await addMotorcycleHistory(motorcycleId, {
        service_date: form.service_date,
        mileage: Number(form.mileage),
        service_description: form.service_description.trim(),
        diagnosis: form.diagnosis.trim(),
        cost: form.cost || "0",
      });
      setForm(EMPTY_ENTRY);
      onAdded();
    } catch (err) {
      setServerError(errorMessage(err, "No se pudo registrar el historial."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-label="Nueva entrada de historial" className="mt-4 flex flex-col gap-4 border-t border-line pt-4">
      <h3 className="m-0 text-base font-semibold text-ink">Nueva entrada</h3>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Fecha de servicio" error={errors.service_date}>
          {(control) => <input {...control} type="date" required value={form.service_date} onChange={(e) => update("service_date", e.target.value)} />}
        </Field>
        <Field label="Kilometraje" error={errors.mileage}>
          {(control) => <input {...control} type="number" inputMode="numeric" min="0" required value={form.mileage} onChange={(e) => update("mileage", e.target.value)} />}
        </Field>
        <Field label="Costo" error={errors.cost}>
          {(control) => <input {...control} type="number" inputMode="decimal" min="0" step="0.01" value={form.cost} onChange={(e) => update("cost", e.target.value)} />}
        </Field>
      </div>
      <Field label="Descripción del servicio" error={errors.service_description}>
        {(control) => <input {...control} required value={form.service_description} onChange={(e) => update("service_description", e.target.value)} />}
      </Field>
      <Field label="Diagnóstico">
        {(control) => <textarea {...control} rows={2} value={form.diagnosis} onChange={(e) => update("diagnosis", e.target.value)} />}
      </Field>
      {serverError && (
        <p role="alert" className="form-error m-0">
          {serverError}
        </p>
      )}
      <div>
        <Button type="submit" disabled={saving}>
          {saving ? "Guardando..." : "Agregar al historial"}
        </Button>
      </div>
    </form>
  );
}
