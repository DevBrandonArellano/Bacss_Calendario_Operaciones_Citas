import { cn } from "@/lib/cn";

export type StatusTone = "neutral" | "info" | "warning" | "success" | "danger";

const TONE_STYLE: Record<StatusTone, string> = {
  neutral: "bg-subtle text-muted",
  info: "bg-status-progress-soft text-status-progress-fg",
  warning: "bg-caution-soft text-caution",
  success: "bg-positive-soft text-positive",
  danger: "bg-negative-soft text-negative",
};

/** Estado con texto (nunca solo color, WCAG 1.4.1) y tonos con contraste en claro y oscuro. */
export function StatusBadge({ label, tone = "neutral", className }: { label: string; tone?: StatusTone; className?: string }) {
  return (
    <span className={cn("inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold", TONE_STYLE[tone], className)}>
      {label}
    </span>
  );
}
