import { ArrowRight } from "lucide-react";
import { useCallback, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";

import { BackLink } from "@/components/ui/BackLink";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmActionDialog } from "@/components/ui/ConfirmActionDialog";
import { Field } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { ResourceView } from "@/components/ui/ResourceView";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { useAuth } from "@/features/auth/useAuth";
import { addWorkOrderItem, getWorkOrder, transitionWorkOrder } from "@/features/moto/api";
import { WORK_ORDER_STATUS_TONE } from "@/features/moto/motoRules";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { errorMessage } from "@/lib/errors";
import { formatCurrency } from "@/lib/format";
import {
  VALID_WORK_ORDER_TRANSITIONS,
  WORK_ORDER_ITEM_TYPE_LABELS,
  WORK_ORDER_STATUS_LABELS,
  type WorkOrder,
  type WorkOrderItemType,
  type WorkOrderStatus,
} from "@/types/moto";

const ITEM_TYPE_OPTIONS: WorkOrderItemType[] = ["part", "labor"];
/** Entregar cierra la orden: ya no admite ítems ni cambios, por eso se confirma. */
const FINAL_STATUS: WorkOrderStatus = "delivered";

export function WorkOrderDetailPage() {
  const { id = "" } = useParams<{ id: string }>();
  const loader = useCallback(() => getWorkOrder(id), [id]);
  const [state, reload] = useAsyncResource(loader);

  return (
    <>
      <BackLink to="/ordenes-trabajo" label="Volver a órdenes de trabajo" />
      <ResourceView state={state} errorTitle="No se pudo cargar la orden de trabajo" onRetry={reload} skeletonClassName="h-96">
        {(order) => <WorkOrderDetail order={order} onChanged={reload} />}
      </ResourceView>
    </>
  );
}

function WorkOrderDetail({ order, onChanged }: { order: WorkOrder; onChanged: () => void }) {
  const { can, organization } = useAuth();
  const canWrite = can("moto:write");
  const currency = organization?.currency;
  const nextStatuses = VALID_WORK_ORDER_TRANSITIONS[order.status];

  const [busy, setBusy] = useState(false);
  const [transitionError, setTransitionError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<WorkOrderStatus | null>(null);

  async function transition(status: WorkOrderStatus) {
    setBusy(true);
    setTransitionError(null);
    try {
      await transitionWorkOrder(order.id, status);
      setConfirming(null);
      onChanged();
    } catch (err) {
      setTransitionError(errorMessage(err, "No se pudo cambiar el estado."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title={`Orden de ${order.motorcycle_plate}`}
        description={
          <>
            {order.motorcycle_label} · Dueño: {order.customer_name} · Recibida el {new Date(order.received_at).toLocaleDateString("es-EC")}
            {" · "}
            <Link to={`/motos/${order.motorcycle}/historial`} className="font-medium text-brand underline-offset-2 hover:underline">
              Historial de la moto
            </Link>
          </>
        }
        actions={<StatusBadge label={WORK_ORDER_STATUS_LABELS[order.status]} tone={WORK_ORDER_STATUS_TONE[order.status]} className="px-3 py-1 text-sm" />}
      />

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Card className="flex flex-col gap-4">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="m-0 text-lg font-semibold text-ink">Ítems</h2>
            <p className="m-0 text-sm text-muted">
              Total <span className="ml-1 text-xl font-bold text-ink tabular-nums">{formatCurrency(order.total, currency)}</span>
            </p>
          </div>
          {order.items.length === 0 ? (
            <p className="m-0 text-sm text-muted">Sin ítems registrados todavía.</p>
          ) : (
            <Table caption="Repuestos y mano de obra">
              <thead>
                <tr>
                  <Th>Tipo</Th>
                  <Th>Descripción</Th>
                  <Th className="text-right">Cant.</Th>
                  <Th className="text-right">Precio unit.</Th>
                  <Th className="text-right">Subtotal</Th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((item) => (
                  <Tr key={item.id}>
                    <Td>{WORK_ORDER_ITEM_TYPE_LABELS[item.item_type]}</Td>
                    <Td>{item.description}</Td>
                    <Td className="text-right tabular-nums">{item.quantity}</Td>
                    <Td className="whitespace-nowrap text-right tabular-nums">{formatCurrency(item.unit_price, currency)}</Td>
                    <Td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatCurrency(item.subtotal, currency)}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
          {canWrite && order.status !== FINAL_STATUS && <AddItemForm orderId={order.id} onAdded={onChanged} />}
        </Card>

        <div className="flex flex-col gap-6">
          <Card className="flex flex-col gap-3">
            <h2 className="m-0 text-lg font-semibold text-ink">Estado</h2>
            {nextStatuses.length === 0 ? (
              <p className="m-0 text-sm text-muted">Esta orden llegó a su estado final.</p>
            ) : canWrite ? (
              <div className="flex flex-col gap-2">
                {nextStatuses.map((status) => (
                  <Button
                    key={status}
                    variant={status === nextStatuses[0] ? "primary" : "secondary"}
                    disabled={busy}
                    onClick={() => (status === FINAL_STATUS ? setConfirming(status) : void transition(status))}
                  >
                    <ArrowRight className="size-4" aria-hidden="true" />
                    Pasar a: {WORK_ORDER_STATUS_LABELS[status]}
                  </Button>
                ))}
              </div>
            ) : (
              <p className="m-0 text-sm text-muted">Siguiente paso: {nextStatuses.map((s) => WORK_ORDER_STATUS_LABELS[s]).join(" o ")}.</p>
            )}
            {transitionError && !confirming && (
              <p role="alert" className="form-error m-0">
                {transitionError}
              </p>
            )}
          </Card>

          <Card className="flex flex-col gap-2">
            <h2 className="m-0 text-lg font-semibold text-ink">Diagnóstico</h2>
            <p className="m-0 whitespace-pre-line text-sm text-ink">{order.diagnosis_notes || "Sin notas de diagnóstico."}</p>
          </Card>
        </div>
      </div>

      {confirming && (
        <ConfirmActionDialog
          title="Entregar la moto"
          message={`La orden de ${order.motorcycle_plate} quedará cerrada con un total de ${formatCurrency(order.total, currency)}. Después no se pueden agregar ítems.`}
          confirmLabel="Marcar como entregada"
          busyLabel="Guardando..."
          busy={busy}
          error={transitionError}
          onConfirm={() => void transition(confirming)}
          onClose={() => {
            setConfirming(null);
            setTransitionError(null);
          }}
        />
      )}
    </>
  );
}

function AddItemForm({ orderId, onAdded }: { orderId: string; onAdded: () => void }) {
  const [itemType, setItemType] = useState<WorkOrderItemType>("part");
  const [description, setDescription] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unitPrice, setUnitPrice] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const quantityValue = Number(quantity);
  const errors = {
    description: submitted && !description.trim() ? "Describe el repuesto o trabajo." : null,
    quantity: submitted && !(Number.isInteger(quantityValue) && quantityValue >= 1) ? "La cantidad debe ser un entero desde 1." : null,
    unitPrice: submitted && (unitPrice === "" || !(Number(unitPrice) >= 0)) ? "Escribe el precio (0 o mayor)." : null,
  };

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    const invalid = !description.trim() || !(Number.isInteger(quantityValue) && quantityValue >= 1) || unitPrice === "" || !(Number(unitPrice) >= 0);
    if (invalid || saving) return;
    setSaving(true);
    setServerError(null);
    try {
      await addWorkOrderItem(orderId, { item_type: itemType, description: description.trim(), quantity: quantityValue, unit_price: unitPrice });
      setDescription("");
      setQuantity("1");
      setUnitPrice("");
      setSubmitted(false);
      onAdded();
    } catch (err) {
      setServerError(errorMessage(err, "No se pudo agregar el ítem."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-label="Agregar ítem" className="flex flex-col gap-4 border-t border-line pt-4">
      <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
        <Field label="Tipo">
          {(control) => (
            <select {...control} value={itemType} onChange={(e) => setItemType(e.target.value as WorkOrderItemType)}>
              {ITEM_TYPE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {WORK_ORDER_ITEM_TYPE_LABELS[option]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Descripción" error={errors.description}>
          {(control) => <input {...control} required value={description} onChange={(e) => setDescription(e.target.value)} />}
        </Field>
        <Field label="Cantidad" error={errors.quantity}>
          {(control) => <input {...control} type="number" inputMode="numeric" min="1" required value={quantity} onChange={(e) => setQuantity(e.target.value)} />}
        </Field>
        <Field label="Precio unitario" error={errors.unitPrice}>
          {(control) => <input {...control} type="number" inputMode="decimal" min="0" step="0.01" required value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} />}
        </Field>
      </div>
      {serverError && (
        <p role="alert" className="form-error m-0">
          {serverError}
        </p>
      )}
      <div>
        <Button type="submit" disabled={saving}>
          {saving ? "Agregando..." : "Agregar ítem"}
        </Button>
      </div>
    </form>
  );
}
