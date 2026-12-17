import { ArrowLeft, CalendarPlus, CreditCard, Pencil } from "lucide-react";
import { useCallback } from "react";
import { Link, useParams } from "react-router-dom";

import { buttonStyles } from "@/components/ui/buttonStyles";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { ResourceView } from "@/components/ui/ResourceView";
import { ActiveBadge, Table, Td, Th, Tr } from "@/components/ui/Table";
import { AppointmentStatusBadge } from "@/features/appointments/AppointmentStatusBadge";
import { useAuth } from "@/features/auth/useAuth";
import { getCustomerHistory } from "@/features/customers/api";
import { DocumentsPanel } from "@/features/documents/DocumentsPanel";
import { methodLabel } from "@/features/payments/labels";
import { PaymentStatusBadge } from "@/features/payments/PaymentStatusBadge";
import { shortTime } from "@/features/scheduling/schedulingRules";
import { TasksPanel } from "@/features/tasks/TasksPanel";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { formatDateEs, parseISODate } from "@/lib/dates";
import { formatCurrency } from "@/lib/format";
import type { CustomerHistory } from "@/types/customer";

export function CustomerHistoryPage() {
  const { id } = useParams<{ id: string }>();
  const loader = useCallback(() => getCustomerHistory(id ?? ""), [id]);
  const [state, reload] = useAsyncResource(loader, Boolean(id));

  return (
    <>
      <Link to="/clientes" className={buttonStyles({ variant: "ghost", size: "sm", className: "mb-4 -ml-3" })}>
        <ArrowLeft className="size-4" aria-hidden="true" />
        Volver a clientes
      </Link>
      <ResourceView state={state} errorTitle="No se pudo cargar el historial del cliente" onRetry={reload} skeletonClassName="h-96">
        {(history) => <HistoryContent history={history} />}
      </ResourceView>
    </>
  );
}

function HistoryContent({ history }: { history: CustomerHistory }) {
  const { can, organization } = useAuth();
  const currency = organization?.currency;
  const bookingUrl = `/citas/nueva?${new URLSearchParams({ customer: history.id, customerName: history.full_name })}`;

  return (
    <>
      <PageHeader
        title={history.full_name}
        description={`Cliente desde el ${formatDateEs(new Date(history.registered_at))}`}
        actions={
          <>
            <ActiveBadge active={history.status === "active"} />
            {can("customers:write") && (
              <Link to={`/clientes/${history.id}/editar`} className={buttonStyles()}>
                <Pencil className="size-4" aria-hidden="true" />
                Editar
              </Link>
            )}
            {can("appointments:write") && history.status === "active" && (
              <Link to={bookingUrl} className={buttonStyles({ variant: "primary" })}>
                <CalendarPlus className="size-4" aria-hidden="true" />
                Nueva cita
              </Link>
            )}
          </>
        }
      />

      <div className="flex flex-col gap-6">
        <section aria-labelledby="history-appointments" className="flex flex-col gap-3">
          <h2 id="history-appointments" className="m-0 text-lg font-semibold text-ink">
            Citas
          </h2>
          {history.appointments.length === 0 ? (
            <p className="m-0 text-sm text-muted">Sin citas registradas todavía.</p>
          ) : (
            <Table caption={`Citas de ${history.full_name}, de la más reciente a la más antigua`}>
              <thead>
                <tr>
                  <Th>Fecha</Th>
                  <Th>Servicio</Th>
                  <Th>Profesional</Th>
                  <Th>Estado</Th>
                </tr>
              </thead>
              <tbody>
                {history.appointments.map((appointment) => (
                  <Tr key={appointment.id}>
                    <Td className="whitespace-nowrap">
                      {formatDateEs(parseISODate(appointment.appointment_date))} · {shortTime(appointment.start_time)}
                    </Td>
                    <Td>{appointment.service_name}</Td>
                    <Td>{appointment.employee_name}</Td>
                    <Td>
                      <AppointmentStatusBadge status={appointment.status} />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </section>

        <section aria-labelledby="history-payments" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="history-payments" className="m-0 text-lg font-semibold text-ink">
              Pagos
            </h2>
            {can("payments:write") && (
              <Link to={`/pagos?customer=${history.id}`} className={buttonStyles({ size: "sm" })}>
                <CreditCard className="size-4" aria-hidden="true" />
                Registrar pago
              </Link>
            )}
          </div>
          {history.payments.length === 0 ? (
            <p className="m-0 text-sm text-muted">Sin pagos registrados todavía.</p>
          ) : (
            <Table caption={`Pagos de ${history.full_name}`}>
              <thead>
                <tr>
                  <Th>Registrado</Th>
                  <Th>Método</Th>
                  <Th className="text-right">Monto</Th>
                  <Th>Estado</Th>
                </tr>
              </thead>
              <tbody>
                {history.payments.map((payment) => (
                  <Tr key={payment.id}>
                    <Td className="whitespace-nowrap">{formatDateEs(new Date(payment.created_at))}</Td>
                    <Td>{methodLabel(payment.method)}</Td>
                    <Td className="text-right tabular-nums">{formatCurrency(payment.amount, currency)}</Td>
                    <Td>
                      <PaymentStatusBadge status={payment.status} />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </section>

        <Card>
          <h2 className="mt-0 text-lg font-semibold text-ink">Documentos</h2>
          <DocumentsPanel ownerType="customer" ownerId={history.id} />
        </Card>

        <Card>
          <h2 className="mt-0 text-lg font-semibold text-ink">Tareas</h2>
          <TasksPanel ownerType="customer" ownerId={history.id} />
        </Card>
      </div>
    </>
  );
}
