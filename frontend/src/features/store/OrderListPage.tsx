import { Plus, ShoppingBag, Trash2 } from "lucide-react";
import { useCallback, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";

import { Button } from "@/components/ui/Button";
import { buttonStyles } from "@/components/ui/buttonStyles";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { ResourceView } from "@/components/ui/ResourceView";
import type { PickedOption } from "@/components/ui/SearchPicker";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { CustomerPicker } from "@/features/appointments/CustomerPicker";
import { useAuth } from "@/features/auth/useAuth";
import { listBranches } from "@/features/branches/api";
import { createOrder, listOrders } from "@/features/store/api";
import { ORDER_STATUS_TONE, validateOrderRows } from "@/features/store/storeRules";
import { VariantPicker } from "@/features/store/VariantPicker";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { errorMessage } from "@/lib/errors";
import { formatCurrency, pluralize } from "@/lib/format";
import { fetchAllPages } from "@/lib/pagination";
import { ORDER_STATUS_LABELS, type OrderStatus } from "@/types/store";

const STATUS_OPTIONS = Object.keys(ORDER_STATUS_LABELS) as OrderStatus[];

export function OrderListPage() {
  const { can, organization } = useAuth();
  const canWrite = can("store:write");
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const search = useDebouncedValue(query.trim());
  const loader = useCallback(() => listOrders({ page, status: status || undefined, search: search || undefined }), [page, status, search]);
  const [state, reload] = useAsyncResource(loader);

  return (
    <>
      <PageHeader title="Pedidos de la tienda" description="Ventas por cliente y su avance hasta la entrega." />

      <div className="flex flex-col gap-6">
        {canWrite && <NewOrderCard />}

        <section aria-labelledby="orders-heading" className="flex flex-col gap-3">
          <h2 id="orders-heading" className="m-0 text-lg font-semibold text-ink">
            Pedidos
          </h2>
          <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
            <Field label="Buscar por cliente">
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
                      {ORDER_STATUS_LABELS[option]}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </div>

          <ResourceView state={state} errorTitle="No se pudo cargar la lista de pedidos" onRetry={reload} skeletonClassName="h-64">
            {(data) =>
              data.results.length === 0 ? (
                <EmptyState icon={ShoppingBag} compact title={status || search ? "Ningún pedido coincide con el filtro." : "No hay pedidos registrados todavía."} />
              ) : (
                <>
                  <Table caption="Pedidos de la tienda">
                    <thead>
                      <tr>
                        <Th>Cliente</Th>
                        <Th>Sucursal</Th>
                        <Th>Productos</Th>
                        <Th className="text-right">Total</Th>
                        <Th>Estado</Th>
                        <Th>Fecha</Th>
                        <Th className="text-right">Detalle</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.results.map((order) => (
                        <Tr key={order.id}>
                          <Td className="font-semibold">{order.customer_name}</Td>
                          <Td>{order.branch_name}</Td>
                          <Td>
                            <span className="block">{pluralize(order.items.length, "producto", "productos")}</span>
                            <span className="block max-w-56 truncate text-xs text-muted">{order.items.map((item) => item.product_name).join(", ")}</span>
                          </Td>
                          <Td className="whitespace-nowrap text-right tabular-nums">{formatCurrency(order.total, organization?.currency)}</Td>
                          <Td>
                            <StatusBadge label={ORDER_STATUS_LABELS[order.status]} tone={ORDER_STATUS_TONE[order.status]} />
                          </Td>
                          <Td className="whitespace-nowrap text-muted">{new Date(order.ordered_at).toLocaleDateString("es-EC")}</Td>
                          <Td className="text-right">
                            <Link to={`/tienda/pedidos/${order.id}`} className={buttonStyles({ variant: "ghost", size: "sm" })} aria-label={`Ver detalle del pedido de ${order.customer_name}`}>
                              Ver detalle
                            </Link>
                          </Td>
                        </Tr>
                      ))}
                    </tbody>
                  </Table>
                  <Pagination page={page} count={data.count} onPageChange={setPage} itemsLabel="pedidos" />
                </>
              )
            }
          </ResourceView>
        </section>
      </div>
    </>
  );
}

interface Line {
  key: number;
  variant: PickedOption | null;
  quantity: string;
}

function NewOrderCard() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const branchesLoader = useCallback(() => fetchAllPages((page) => listBranches({ page })), []);
  const [branches] = useAsyncResource(branchesLoader);

  const [customer, setCustomer] = useState<PickedOption | null>(null);
  const [branchId, setBranchId] = useState("");
  const [lines, setLines] = useState<Line[]>([{ key: 0, variant: null, quantity: "1" }]);
  const [nextKey, setNextKey] = useState(1);
  const [submitted, setSubmitted] = useState(false);
  const [creating, setCreating] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const rows = lines.map((line) => ({ product_variant_id: line.variant?.id ?? "", quantity: Number(line.quantity), label: line.variant?.label ?? "" }));
  const linesError = validateOrderRows(rows);
  // Con una sola sucursal se elige sola.
  const branchOptions = branches.status === "ready" ? branches.data.results : [];
  const effectiveBranch = branchId || (branchOptions.length === 1 ? branchOptions[0].id : "");

  function updateLine(key: number, patch: Partial<Line>) {
    setLines((previous) => previous.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!customer || !effectiveBranch || linesError || creating) return;
    setCreating(true);
    setServerError(null);
    try {
      const created = await createOrder({
        customer_id: customer.id,
        branch_id: effectiveBranch,
        items: rows.map(({ product_variant_id, quantity }) => ({ product_variant_id, quantity })),
      });
      navigate(`/tienda/pedidos/${created.id}`);
    } catch (err) {
      setServerError(errorMessage(err, "No se pudo crear el pedido."));
      setCreating(false);
    }
  }

  return (
    <Card>
      <h2 id="new-order-heading" className="m-0 mb-4 text-lg font-semibold text-ink">
        Nuevo pedido
      </h2>
      <form aria-labelledby="new-order-heading" onSubmit={handleCreate} noValidate className="flex flex-col gap-4">
        <div className="grid gap-4 md:grid-cols-2">
          <CustomerPicker value={customer} onChange={setCustomer} canRegister={can("customers:write")} error={submitted && !customer ? "Elige el cliente." : null} />
          <Field label="Sucursal" error={submitted && !effectiveBranch ? "Elige la sucursal." : null}>
            {(control) => (
              <select {...control} value={effectiveBranch} onChange={(e) => setBranchId(e.target.value)} disabled={branches.status !== "ready"}>
                <option value="">{branches.status === "loading" ? "Cargando..." : "Selecciona una sucursal"}</option>
                {branchOptions.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>

        <fieldset className="m-0 flex flex-col gap-3 rounded-xl border border-line p-4">
          <legend className="px-1 text-sm font-medium text-ink">Productos</legend>
          {lines.map((line, index) => (
            <div key={line.key} className="grid items-start gap-3 sm:grid-cols-[1fr_7rem_auto]">
              <VariantPicker label={`Producto ${index + 1}`} value={line.variant} onChange={(variant) => updateLine(line.key, { variant })} />
              <Field label={`Cantidad ${index + 1}`}>
                {(control) => <input {...control} type="number" inputMode="numeric" min="1" value={line.quantity} onChange={(e) => updateLine(line.key, { quantity: e.target.value })} />}
              </Field>
              <Button
                variant="ghost"
                className="sm:mt-6"
                disabled={lines.length === 1}
                onClick={() => setLines((previous) => previous.filter((item) => item.key !== line.key))}
                aria-label={`Quitar producto ${index + 1}`}
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            </div>
          ))}
          <div>
            <Button
              size="sm"
              onClick={() => {
                setLines((previous) => [...previous, { key: nextKey, variant: null, quantity: "1" }]);
                setNextKey((key) => key + 1);
              }}
            >
              <Plus className="size-4" aria-hidden="true" />
              Agregar otro producto
            </Button>
          </div>
          {submitted && linesError && <p className="m-0 text-sm text-negative">{linesError}</p>}
          <p className="m-0 text-xs text-muted">El precio y el total los calcula el sistema al crear el pedido, con el precio vigente.</p>
        </fieldset>

        {serverError && (
          <p role="alert" className="form-error m-0">
            {serverError}
          </p>
        )}
        <div>
          <Button variant="primary" type="submit" disabled={creating}>
            {creating ? "Creando..." : "Crear pedido"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
