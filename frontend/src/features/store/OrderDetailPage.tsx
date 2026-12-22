import { useCallback, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { BackLink } from "@/components/ui/BackLink";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmActionDialog } from "@/components/ui/ConfirmActionDialog";
import { PageHeader } from "@/components/ui/PageHeader";
import { ResourceView } from "@/components/ui/ResourceView";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { useAuth } from "@/features/auth/useAuth";
import { getOrder, transitionOrder } from "@/features/store/api";
import { ORDER_STATUS_TONE, formatAttributes } from "@/features/store/storeRules";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { errorMessage } from "@/lib/errors";
import { formatCurrency } from "@/lib/format";
import { ORDER_STATUS_LABELS, VALID_ORDER_TRANSITIONS, type Order, type OrderStatus } from "@/types/store";

export function OrderDetailPage() {
  const { id = "" } = useParams<{ id: string }>();
  const loader = useCallback(() => getOrder(id), [id]);
  const [state, reload] = useAsyncResource(loader);

  return (
    <>
      <BackLink to="/tienda/pedidos" label="Volver a pedidos" />
      <ResourceView state={state} errorTitle="No se pudo cargar el pedido" onRetry={reload} skeletonClassName="h-72">
        {(order) => <OrderDetail order={order} onChanged={reload} />}
      </ResourceView>
    </>
  );
}

function OrderDetail({ order, onChanged }: { order: Order; onChanged: () => void }) {
  const { can, organization } = useAuth();
  const canWrite = can("store:write");
  const currency = organization?.currency;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmingCancel, setConfirmingCancel] = useState(false);

  const nextStatuses = VALID_ORDER_TRANSITIONS[order.status];
  const forward = nextStatuses.filter((status) => status !== "cancelled");
  const canCancel = nextStatuses.includes("cancelled");

  async function transition(status: OrderStatus) {
    setBusy(true);
    setError(null);
    try {
      await transitionOrder(order.id, status);
      setConfirmingCancel(false);
      onChanged();
    } catch (err) {
      setError(errorMessage(err, "No se pudo cambiar el estado."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title={`Pedido de ${order.customer_name}`}
        description={
          <>
            {order.branch_name} · {new Date(order.ordered_at).toLocaleString("es-EC")}
            {can("customers:read") && (
              <>
                {" · "}
                <Link to={`/clientes/${order.customer}/historial`} className="underline underline-offset-2">
                  Ver cliente
                </Link>
              </>
            )}
          </>
        }
        actions={<StatusBadge label={ORDER_STATUS_LABELS[order.status]} tone={ORDER_STATUS_TONE[order.status]} className="px-3 py-1 text-sm" />}
      />

      <div className="flex flex-col gap-6">
        <Card>
          <h2 className="m-0 mb-4 text-lg font-semibold text-ink">Productos</h2>
          {order.items.length === 0 ? (
            <p className="m-0 text-sm text-muted">Sin productos registrados.</p>
          ) : (
            <Table caption={`Productos del pedido de ${order.customer_name}`}>
              <thead>
                <tr>
                  <Th>Producto</Th>
                  <Th>SKU</Th>
                  <Th className="text-right">Cantidad</Th>
                  <Th className="text-right">Precio unitario</Th>
                  <Th className="text-right">Subtotal</Th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((item) => {
                  const attributes = formatAttributes(item.variant_attributes);
                  return (
                    <Tr key={item.id}>
                      <Td>
                        <span className="block font-semibold">{item.product_name}</span>
                        {attributes && <span className="block text-xs text-muted">{attributes}</span>}
                      </Td>
                      <Td className="text-muted">{item.variant_sku}</Td>
                      <Td className="text-right tabular-nums">{item.quantity}</Td>
                      <Td className="whitespace-nowrap text-right tabular-nums">{formatCurrency(item.unit_price, currency)}</Td>
                      <Td className="whitespace-nowrap text-right tabular-nums">{formatCurrency(item.subtotal, currency)}</Td>
                    </Tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <Td colSpan={4} className="text-right font-semibold">
                    Total
                  </Td>
                  <Td className="whitespace-nowrap text-right text-base font-semibold tabular-nums">{formatCurrency(order.total, currency)}</Td>
                </tr>
              </tfoot>
            </Table>
          )}
        </Card>

        <Card className="flex flex-col gap-3">
          <h2 className="m-0 text-lg font-semibold text-ink">Cambiar estado</h2>
          {nextStatuses.length === 0 ? (
            <p className="m-0 text-sm text-muted">Este pedido llegó a su estado final.</p>
          ) : !canWrite ? (
            <p className="m-0 text-sm text-muted">Siguiente paso: {ORDER_STATUS_LABELS[forward[0] ?? "cancelled"]}. No tienes permiso para cambiarlo.</p>
          ) : (
            <div className="flex flex-wrap gap-3">
              {forward.map((status) => (
                <Button key={status} variant="primary" disabled={busy} onClick={() => void transition(status)}>
                  Pasar a: {ORDER_STATUS_LABELS[status]}
                </Button>
              ))}
              {canCancel && (
                <Button variant="danger" disabled={busy} onClick={() => setConfirmingCancel(true)}>
                  Pasar a: {ORDER_STATUS_LABELS.cancelled}
                </Button>
              )}
            </div>
          )}
          {error && !confirmingCancel && (
            <p role="alert" className="form-error m-0">
              {error}
            </p>
          )}
        </Card>
      </div>

      {confirmingCancel && (
        <ConfirmActionDialog
          title="Cancelar pedido"
          message={`El pedido de ${order.customer_name} por ${formatCurrency(order.total, currency)} quedará cancelado y no podrá reactivarse.`}
          confirmLabel="Cancelar pedido"
          busyLabel="Cancelando..."
          busy={busy}
          error={error}
          onConfirm={() => void transition("cancelled")}
          onClose={() => {
            setConfirmingCancel(false);
            setError(null);
          }}
        />
      )}
    </>
  );
}
