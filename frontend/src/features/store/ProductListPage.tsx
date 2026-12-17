import { Package, Pencil, Plus } from "lucide-react";
import { useCallback, useState } from "react";
import { Link } from "react-router-dom";

import { buttonStyles } from "@/components/ui/buttonStyles";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { ResourceView } from "@/components/ui/ResourceView";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { useAuth } from "@/features/auth/useAuth";
import { listProducts } from "@/features/store/api";
import { PRODUCT_STATUS_TONE, isLowStock } from "@/features/store/storeRules";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { formatCurrency } from "@/lib/format";
import { PRODUCT_STATUS_LABELS, type ProductStatus } from "@/types/store";

const STATUS_OPTIONS = Object.keys(PRODUCT_STATUS_LABELS) as ProductStatus[];

export function ProductListPage() {
  const { can, organization } = useAuth();
  const canWrite = can("store:write");
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const search = useDebouncedValue(query.trim());
  const loader = useCallback(() => listProducts({ page, status: status || undefined, search: search || undefined }), [page, status, search]);
  const [state, reload] = useAsyncResource(loader);

  return (
    <>
      <PageHeader
        title="Productos"
        description="Catálogo con precio, stock y variantes."
        actions={
          canWrite && (
            <Link to="/tienda/productos/nuevo" className={buttonStyles({ variant: "primary" })}>
              <Plus className="size-4" aria-hidden="true" />
              Nuevo producto
            </Link>
          )
        }
      />

      <div className="mb-4 grid max-w-2xl gap-4 sm:grid-cols-2">
        <Field label="Buscar" hint="Nombre, SKU o categoría.">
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
              {STATUS_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {PRODUCT_STATUS_LABELS[option]}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>

      <ResourceView state={state} errorTitle="No se pudo cargar la lista de productos" onRetry={reload} skeletonClassName="h-64">
        {(data) =>
          data.results.length === 0 ? (
            <EmptyState icon={Package} title={search || status ? "Ningún producto coincide con el filtro." : "No hay productos registrados todavía."} />
          ) : (
            <>
              <Table caption="Productos">
                <thead>
                  <tr>
                    <Th>SKU</Th>
                    <Th>Nombre</Th>
                    <Th>Categoría</Th>
                    <Th className="text-right">Precio</Th>
                    <Th className="text-right">Stock</Th>
                    <Th>Estado</Th>
                    {canWrite && <Th className="text-right">Acciones</Th>}
                  </tr>
                </thead>
                <tbody>
                  {data.results.map((product) => {
                    const low = isLowStock(product.stock, product.min_stock);
                    return (
                      <Tr key={product.id}>
                        <Td className="whitespace-nowrap text-muted">{product.sku}</Td>
                        <Td className="font-semibold">{product.name}</Td>
                        <Td>{product.category || "—"}</Td>
                        <Td className="whitespace-nowrap text-right tabular-nums">{formatCurrency(product.price, organization?.currency)}</Td>
                        <Td className="whitespace-nowrap text-right tabular-nums">
                          {product.stock}
                          {low && <StatusBadge label="Stock bajo" tone="warning" className="ml-2" />}
                        </Td>
                        <Td>
                          <StatusBadge label={PRODUCT_STATUS_LABELS[product.status]} tone={PRODUCT_STATUS_TONE[product.status]} />
                        </Td>
                        {canWrite && (
                          <Td className="text-right">
                            <Link to={`/tienda/productos/${product.id}/editar`} className={buttonStyles({ variant: "ghost", size: "sm" })} aria-label={`Editar ${product.name}`}>
                              <Pencil className="size-4" aria-hidden="true" />
                              Editar
                            </Link>
                          </Td>
                        )}
                      </Tr>
                    );
                  })}
                </tbody>
              </Table>
              <Pagination page={page} count={data.count} onPageChange={setPage} itemsLabel="productos" />
            </>
          )
        }
      </ResourceView>
    </>
  );
}
