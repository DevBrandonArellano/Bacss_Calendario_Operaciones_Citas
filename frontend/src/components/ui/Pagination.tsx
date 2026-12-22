import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/Button";
import { DEFAULT_PAGE_SIZE, totalPages } from "@/lib/pagination";

interface PaginationProps {
  page: number;
  count: number;
  onPageChange: (page: number) => void;
  pageSize?: number;
  /** Nombre en plural de lo que se lista, para el resumen («41 profesionales»). */
  itemsLabel: string;
}

/** Paginación accesible: anuncia la página actual y no se muestra si todo cabe en una. */
export function Pagination({ page, count, onPageChange, pageSize = DEFAULT_PAGE_SIZE, itemsLabel }: PaginationProps) {
  const pages = totalPages(count, pageSize);
  if (pages <= 1) return null;

  return (
    <nav aria-label="Paginación" className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p aria-live="polite" className="m-0 text-sm text-muted">
        Página {page} de {pages} · {count} {itemsLabel}
      </p>
      <div className="flex gap-2">
        <Button size="sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          <ChevronLeft className="size-4" aria-hidden="true" />
          Anterior
        </Button>
        <Button size="sm" disabled={page >= pages} onClick={() => onPageChange(page + 1)}>
          Siguiente
          <ChevronRight className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
}
