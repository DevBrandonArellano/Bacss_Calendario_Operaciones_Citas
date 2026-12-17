import type { HTMLAttributes, ReactNode, TdHTMLAttributes, ThHTMLAttributes } from "react";

import { cn } from "@/lib/cn";

interface TableProps {
  /** Descripción accesible de la tabla (se lee como `caption` oculto). */
  caption: string;
  children: ReactNode;
}

/** Tabla de datos en tarjeta, con desplazamiento horizontal en pantallas estrechas. */
export function Table({ caption, children }: TableProps) {
  return (
    <div className="overflow-x-auto rounded-card border border-line bg-surface shadow-card">
      <table className="m-0 w-full border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        {children}
      </table>
    </div>
  );
}

export function Th({ className, ...rest }: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      scope="col"
      className={cn("border-0 border-b border-line bg-subtle px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted", className)}
      {...rest}
    />
  );
}

export function Td({ className, ...rest }: TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn("border-0 border-b border-line px-4 py-3 align-middle text-ink", className)} {...rest} />;
}

export function Tr({ className, ...rest }: HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={cn("last:[&>td]:border-b-0 hover:bg-subtle/60", className)} {...rest} />;
}

/** Estado activo/inactivo con texto (no solo color) para cumplir WCAG 1.4.1. */
export function ActiveBadge({ active, activeLabel = "Activo", inactiveLabel = "Inactivo" }: { active: boolean; activeLabel?: string; inactiveLabel?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold",
        active ? "bg-positive-soft text-positive" : "bg-subtle text-muted"
      )}
    >
      <span aria-hidden="true" className={cn("size-1.5 rounded-full", active ? "bg-positive" : "bg-muted")} />
      {active ? activeLabel : inactiveLabel}
    </span>
  );
}
