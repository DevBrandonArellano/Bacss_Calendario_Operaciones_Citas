import { CreditCard, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { Button } from "@/components/ui/Button";
import { ConfirmActionDialog } from "@/components/ui/ConfirmActionDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { ResourceView } from "@/components/ui/ResourceView";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import type { PickedCustomer } from "@/features/appointments/CustomerPicker";
import { useAuth } from "@/features/auth/useAuth";
import { getCustomer } from "@/features/customers/api";
import { listPayments, refundPayment } from "@/features/payments/api";
import { methodLabel } from "@/features/payments/labels";
import { PaymentStatusBadge } from "@/features/payments/PaymentStatusBadge";
import { RegisterPaymentCard } from "@/features/payments/RegisterPaymentCard";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { formatDateEs, parseISODate } from "@/lib/dates";
import { errorMessage } from "@/lib/errors";
import { formatCurrency } from "@/lib/format";
import type { Payment } from "@/types/payment";

const CUSTOMER_PARAM = "customer";

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString("es-EC", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function PaymentsPage() {
  const { can, organization } = useAuth();
  const canWrite = can("payments:write");
  const currency = organization?.currency;
  const [searchParams, setSearchParams] = useSearchParams();
  const customerParam = searchParams.get(CUSTOMER_PARAM);

  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");

  // El cliente elegido filtra el historial y es a quien se le registra el pago.
  const [customer, setCustomer] = useState<PickedCustomer | null>(null);
  useEffect(() => {
    if (!customerParam) return;
    let active = true;
    getCustomer(customerParam)
      .then((found) => active && setCustomer({ id: found.id, label: found.full_name }))
      .catch(() => active && setCustomer(null));
    return () => {
      active = false;
    };
  }, [customerParam]);

  function changeCustomer(picked: PickedCustomer | null) {
    setCustomer(picked);
    setPage(1);
    // Quitar el cliente también lo quita de la URL: antes el historial seguía filtrado por él.
    setSearchParams(picked ? { [CUSTOMER_PARAM]: picked.id } : {}, { replace: true });
  }

  const customerId = customer?.id ?? customerParam ?? undefined;
  const loader = useCallback(() => listPayments({ page, status: statusFilter || undefined, customer: customerId }), [page, statusFilter, customerId]);
  const [state, reload] = useAsyncResource(loader);

  const [toRefund, setToRefund] = useState<Payment | null>(null);
  const [refunding, setRefunding] = useState(false);
  const [refundError, setRefundError] = useState<string | null>(null);

  async function confirmRefund() {
    if (!toRefund) return;
    setRefunding(true);
    setRefundError(null);
    try {
      await refundPayment(toRefund.id);
      setToRefund(null);
      reload();
    } catch (error) {
      setRefundError(errorMessage(error, "No se pudo reembolsar el pago."));
    } finally {
      setRefunding(false);
    }
  }

  return (
    <>
      <PageHeader title="Pagos" description="Cobros registrados por cliente y cita, con su estado y reembolsos." />

      <div className="flex flex-col gap-6">
        {canWrite && <RegisterPaymentCard customer={customer} onCustomerChange={changeCustomer} onRegistered={reload} />}

        <section aria-labelledby="payments-list-heading" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 id="payments-list-heading" className="m-0 text-lg font-semibold text-ink">
                Historial
              </h2>
              {customer && (
                <p className="m-0 mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
                  Pagos de <strong className="text-ink">{customer.label}</strong>
                  <Button variant="ghost" size="sm" onClick={() => changeCustomer(null)}>
                    <X className="size-4" aria-hidden="true" />
                    Ver todos
                  </Button>
                </p>
              )}
            </div>
            <div className="w-56">
              <Field label="Estado">
                {(control) => (
                  <select
                    {...control}
                    value={statusFilter}
                    onChange={(e) => {
                      setPage(1);
                      setStatusFilter(e.target.value);
                    }}
                  >
                    <option value="">Todos</option>
                    <option value="paid">Pagado</option>
                    <option value="refunded">Reembolsado</option>
                  </select>
                )}
              </Field>
            </div>
          </div>

          <ResourceView state={state} errorTitle="No se pudo cargar la lista de pagos" onRetry={reload} skeletonClassName="h-64">
            {(data) =>
              data.results.length === 0 ? (
                <EmptyState icon={CreditCard} compact title="No hay pagos registrados todavía." />
              ) : (
                <>
                  <Table caption="Historial de pagos">
                    <thead>
                      <tr>
                        <Th>Cliente</Th>
                        <Th>Cita</Th>
                        <Th className="text-right">Monto</Th>
                        <Th>Método</Th>
                        <Th>Estado</Th>
                        <Th>Registrado</Th>
                        {canWrite && <Th className="text-right">Acciones</Th>}
                      </tr>
                    </thead>
                    <tbody>
                      {data.results.map((payment) => (
                        <Tr key={payment.id}>
                          <Td className="font-semibold">{payment.customer_name}</Td>
                          <Td className="whitespace-nowrap">{payment.appointment_date ? formatDateEs(parseISODate(payment.appointment_date)) : "—"}</Td>
                          <Td className="whitespace-nowrap text-right tabular-nums">{formatCurrency(payment.amount, currency)}</Td>
                          <Td>{methodLabel(payment.method)}</Td>
                          <Td>
                            <PaymentStatusBadge status={payment.status} />
                          </Td>
                          <Td className="whitespace-nowrap text-muted">{formatDateTime(payment.created_at)}</Td>
                          {canWrite && (
                            <Td className="text-right">
                              {payment.status === "paid" && (
                                <Button size="sm" variant="ghost" onClick={() => setToRefund(payment)}>
                                  Reembolsar
                                </Button>
                              )}
                            </Td>
                          )}
                        </Tr>
                      ))}
                    </tbody>
                  </Table>
                  <Pagination page={page} count={data.count} onPageChange={setPage} itemsLabel="pagos" />
                </>
              )
            }
          </ResourceView>
        </section>
      </div>

      {toRefund && (
        <ConfirmActionDialog
          title="Reembolsar pago"
          message={`Se reembolsarán ${formatCurrency(toRefund.amount, currency)} (${methodLabel(toRefund.method)}) a ${toRefund.customer_name}. El pago quedará como «Reembolsado» y no se puede deshacer.`}
          confirmLabel="Reembolsar"
          busyLabel="Reembolsando..."
          busy={refunding}
          error={refundError}
          onConfirm={() => void confirmRefund()}
          onClose={() => {
            setToRefund(null);
            setRefundError(null);
          }}
        />
      )}
    </>
  );
}
