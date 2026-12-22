import { Wrench } from "lucide-react";
import { useCallback, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import { Button } from "@/components/ui/Button";
import { buttonStyles } from "@/components/ui/buttonStyles";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { ResourceView } from "@/components/ui/ResourceView";
import type { PickedOption } from "@/components/ui/SearchPicker";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { useAuth } from "@/features/auth/useAuth";
import { createWorkOrder, listWorkOrders } from "@/features/moto/api";
import { MotorcyclePicker } from "@/features/moto/MotorcyclePicker";
import { WORK_ORDER_STATUS_TONE } from "@/features/moto/motoRules";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { errorMessage } from "@/lib/errors";
import { formatCurrency } from "@/lib/format";
import { WORK_ORDER_STATUS_LABELS, type WorkOrderStatus } from "@/types/moto";

export function WorkOrderListPage() {
  const { can, organization } = useAuth();
  const canWrite = can("moto:write");
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const search = useDebouncedValue(query.trim());
  const loader = useCallback(
    () => listWorkOrders({ page, status: status || undefined, search: search || undefined }),
    [page, status, search]
  );
  const [state, reload] = useAsyncResource(loader);

  return (
    <>
      <PageHeader title="Órdenes de trabajo" description="Recepción, diagnóstico, reparación y entrega de cada moto." />

      <div className="flex flex-col gap-6">
        {canWrite && <NewWorkOrderCard />}

        <section aria-labelledby="work-orders-heading" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 id="work-orders-heading" className="m-0 text-lg font-semibold text-ink">
              Órdenes
            </h2>
            <div className="flex flex-wrap gap-4">
              <div className="w-64">
                <Field label="Buscar" hint="Placa o dueño.">
                  {(control) => (
                    <input
                      {...control}
                      type="search"
                      value={query}
                      onChange={(e) => {
                        setPage(1);
                        setQuery(e.target.value);
                      }}
                    />
                  )}
                </Field>
              </div>
              <div className="w-56">
                <Field label="Estado">
                  {(control) => (
                    <select
                      {...control}
                      value={status}
                      onChange={(e) => {
                        setPage(1);
                        setStatus(e.target.value);
                      }}
                    >
                      <option value="">Todos</option>
                      {(Object.keys(WORK_ORDER_STATUS_LABELS) as WorkOrderStatus[]).map((option) => (
                        <option key={option} value={option}>
                          {WORK_ORDER_STATUS_LABELS[option]}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
              </div>
            </div>
          </div>

          <ResourceView state={state} errorTitle="No se pudo cargar la lista de órdenes de trabajo" onRetry={reload} skeletonClassName="h-64">
            {(data) =>
              data.results.length === 0 ? (
                <EmptyState icon={Wrench} compact title={status || search ? "Ninguna orden coincide con el filtro." : "No hay órdenes de trabajo todavía."} />
              ) : (
                <>
                  <Table caption="Órdenes de trabajo">
                    <thead>
                      <tr>
                        <Th>Moto</Th>
                        <Th>Dueño</Th>
                        <Th>Estado</Th>
                        <Th className="text-right">Total</Th>
                        <Th>Recibida</Th>
                        <Th className="text-right">Detalle</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.results.map((order) => (
                        <Tr key={order.id}>
                          <Td>
                            <span className="block font-semibold">{order.motorcycle_plate}</span>
                            <span className="block text-xs text-muted">{order.motorcycle_label}</span>
                          </Td>
                          <Td>{order.customer_name}</Td>
                          <Td>
                            <StatusBadge label={WORK_ORDER_STATUS_LABELS[order.status]} tone={WORK_ORDER_STATUS_TONE[order.status]} />
                          </Td>
                          <Td className="whitespace-nowrap text-right tabular-nums">{formatCurrency(order.total, organization?.currency)}</Td>
                          <Td className="whitespace-nowrap text-muted">{new Date(order.received_at).toLocaleDateString("es-EC")}</Td>
                          <Td className="text-right">
                            <Link
                              to={`/ordenes-trabajo/${order.id}`}
                              className={buttonStyles({ variant: "ghost", size: "sm" })}
                              aria-label={`Ver detalle de la orden de ${order.motorcycle_plate}`}
                            >
                              Ver detalle
                            </Link>
                          </Td>
                        </Tr>
                      ))}
                    </tbody>
                  </Table>
                  <Pagination page={page} count={data.count} onPageChange={setPage} itemsLabel="órdenes" />
                </>
              )
            }
          </ResourceView>
        </section>
      </div>
    </>
  );
}

function NewWorkOrderCard() {
  const navigate = useNavigate();
  // `?motorcycle=&motorcycleLabel=` llega desde el historial de la moto.
  const [params] = useSearchParams();
  const presetId = params.get("motorcycle");
  const [motorcycle, setMotorcycle] = useState<PickedOption | null>(() =>
    presetId ? { id: presetId, label: params.get("motorcycleLabel") ?? "Moto seleccionada" } : null
  );
  const [notes, setNotes] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [creating, setCreating] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!motorcycle || creating) return;
    setCreating(true);
    setServerError(null);
    try {
      const created = await createWorkOrder({ motorcycle_id: motorcycle.id, diagnosis_notes: notes.trim() });
      navigate(`/ordenes-trabajo/${created.id}`);
    } catch (err) {
      setServerError(errorMessage(err, "No se pudo crear la orden de trabajo."));
      setCreating(false);
    }
  }

  return (
    <Card>
      <h2 id="new-work-order-heading" className="m-0 mb-4 text-lg font-semibold text-ink">
        Nueva orden de trabajo
      </h2>
      <form aria-labelledby="new-work-order-heading" onSubmit={handleCreate} noValidate className="flex flex-col gap-4">
        <MotorcyclePicker value={motorcycle} onChange={setMotorcycle} error={submitted && !motorcycle ? "Elige la moto que ingresa al taller." : null} />
        <Field label="Notas de recepción (opcional)" hint="Lo que reporta el cliente al dejar la moto.">
          {(control) => <textarea {...control} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />}
        </Field>
        {serverError && (
          <p role="alert" className="form-error m-0">
            {serverError}
          </p>
        )}
        <div>
          <Button variant="primary" type="submit" disabled={creating}>
            {creating ? "Creando..." : "Crear orden de trabajo"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
