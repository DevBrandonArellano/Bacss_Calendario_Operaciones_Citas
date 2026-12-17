import { paymentStatusLabel } from "@/features/payments/labels";
import { cn } from "@/lib/cn";
import type { PaymentStatus } from "@/types/payment";

const STYLE: Record<PaymentStatus, string> = {
  paid: "bg-positive-soft text-positive",
  pending: "bg-caution-soft text-caution",
  refunded: "bg-subtle text-muted",
};

/** Estado del pago con texto (no solo color, WCAG 1.4.1) y tokens válidos en claro y oscuro. */
export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold", STYLE[status])}>
      {paymentStatusLabel(status)}
    </span>
  );
}
