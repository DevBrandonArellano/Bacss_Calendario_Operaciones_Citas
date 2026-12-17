import { useCallback, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { listAppointments } from "@/features/appointments/api";
import { CustomerPicker, type PickedCustomer } from "@/features/appointments/CustomerPicker";
import { methodLabel } from "@/features/payments/labels";
import { createPayment } from "@/features/payments/api";
import { shortTime } from "@/features/scheduling/schedulingRules";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { formatDateEs, parseISODate } from "@/lib/dates";
import { errorMessage } from "@/lib/errors";
import { MAX_PAGE_SIZE } from "@/lib/pagination";
import { STATUS_LABELS, type Appointment } from "@/types/appointment";
import type { PaymentMethod } from "@/types/payment";

const METHOD_OPTIONS: PaymentMethod[] = ["cash", "transfer", "card", "other"];

function appointmentLabel(appointment: Appointment): string {
  const when = `${formatDateEs(parseISODate(appointment.appointment_date))} ${shortTime(appointment.start_time)}`;
  return `${when} · ${appointment.service_name} · ${STATUS_LABELS[appointment.status]}`;
}

interface RegisterPaymentCardProps {
  customer: PickedCustomer | null;
  onCustomerChange: (customer: PickedCustomer | null) => void;
  onRegistered: () => void;
}

/** Registro de un pago: cliente, cita opcional (sus más recientes), monto y método. */
export function RegisterPaymentCard({ customer, onCustomerChange, onRegistered }: RegisterPaymentCardProps) {
  const [appointmentId, setAppointmentId] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const customerId = customer?.id;
  const loader = useCallback(
    () => listAppointments({ customer: customerId, ordering: "-appointment_date", page_size: MAX_PAGE_SIZE }),
    [customerId]
  );
  const [appointments] = useAsyncResource(loader, Boolean(customerId));

  const customerError = submitted && !customer ? "Elige el cliente que paga." : null;
  const amountError = submitted && !(Number(amount) > 0) ? "Ingresa un monto mayor a cero." : null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    setSuccess(null);
    if (!customer || !(Number(amount) > 0) || submitting) return;

    setSubmitting(true);
    setServerError(null);
    try {
      await createPayment({ customer_id: customer.id, appointment_id: appointmentId || null, amount, method });
      setAmount("");
      setAppointmentId("");
      setSubmitted(false);
      setSuccess(`Pago registrado para ${customer.label}.`);
      onRegistered();
    } catch (error) {
      setServerError(errorMessage(error, "No se pudo registrar el pago."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <h2 id="register-payment-heading" className="mt-0 mb-4 text-lg font-semibold text-ink">
        Registrar pago
      </h2>
      <form aria-labelledby="register-payment-heading" onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <CustomerPicker
          value={customer}
          error={customerError}
          canRegister={false}
          onChange={(picked) => {
            setAppointmentId("");
            onCustomerChange(picked);
          }}
        />
        <div className="grid gap-4 md:grid-cols-[2fr_1fr_1fr]">
          <Field label="Cita relacionada (opcional)" hint={customer ? undefined : "Primero elige el cliente."}>
            {(control) => (
              <select {...control} disabled={!customer} value={appointmentId} onChange={(e) => setAppointmentId(e.target.value)}>
                <option value="">Sin cita asociada</option>
                {appointments.status === "ready" &&
                  appointments.data.results.map((appointment) => (
                    <option key={appointment.id} value={appointment.id}>
                      {appointmentLabel(appointment)}
                    </option>
                  ))}
              </select>
            )}
          </Field>
          <Field label="Monto" error={amountError}>
            {(control) => (
              <input {...control} type="number" inputMode="decimal" min="0.01" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} />
            )}
          </Field>
          <Field label="Método">
            {(control) => (
              <select {...control} value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
                {METHOD_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {methodLabel(option)}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
        {serverError && (
          <p role="alert" className="form-error m-0">
            {serverError}
          </p>
        )}
        {success && (
          <p role="status" className="m-0 text-sm font-medium text-positive">
            {success}
          </p>
        )}
        <div>
          <Button variant="primary" type="submit" disabled={submitting}>
            {submitting ? "Registrando..." : "Registrar pago"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
