import { History, Pencil, Plus, Trash2, Users } from "lucide-react";
import { useCallback, useState } from "react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/Button";
import { buttonStyles } from "@/components/ui/buttonStyles";
import { ConfirmActionDialog } from "@/components/ui/ConfirmActionDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { ResourceView } from "@/components/ui/ResourceView";
import { ActiveBadge, Table, Td, Th, Tr } from "@/components/ui/Table";
import { useAuth } from "@/features/auth/useAuth";
import { deleteCustomer, listCustomers } from "@/features/customers/api";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { errorMessage } from "@/lib/errors";
import type { Customer } from "@/types/customer";

const ORDERINGS = [
  { value: "last_name", label: "Apellido (A-Z)" },
  { value: "-last_name", label: "Apellido (Z-A)" },
  { value: "-registered_at", label: "Más recientes primero" },
];

export function CustomerListPage() {
  const { can } = useAuth();
  const canWrite = can("customers:write");

  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [ordering, setOrdering] = useState("last_name");
  const search = useDebouncedValue(query.trim());

  const loader = useCallback(
    () =>
      listCustomers({
        page,
        // La búsqueda ordena por relevancia; el orden elegido aplica al listado normal.
        ordering: search ? undefined : ordering,
        status: status || undefined,
        q: search || undefined,
      }),
    [page, ordering, status, search]
  );
  const [state, reload] = useAsyncResource(loader);

  const [toDelete, setToDelete] = useState<Customer | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function confirmDelete() {
    if (!toDelete) return;
    setBusy(true);
    setDeleteError(null);
    try {
      await deleteCustomer(toDelete.id);
      setToDelete(null);
      reload();
    } catch (error) {
      setDeleteError(errorMessage(error, "No se pudo eliminar el cliente."));
    } finally {
      setBusy(false);
    }
  }

  const filtered = Boolean(search || status);

  return (
    <>
      <PageHeader
        title="Clientes"
        description="Las personas que atiendes, con sus datos de contacto y su historial."
        actions={
          canWrite && (
            <Link to="/clientes/nuevo" className={buttonStyles({ variant: "primary" })}>
              <Plus className="size-4" aria-hidden="true" />
              Nuevo cliente
            </Link>
          )
        }
      />

      <div className="mb-4 grid gap-4 md:grid-cols-[2fr_1fr_1fr]">
        <Field label="Buscar" hint="Nombre, documento, teléfono o email.">
          {(control) => (
            <input
              {...control}
              type="search"
              value={query}
              onChange={(event) => {
                setPage(1);
                setQuery(event.target.value);
              }}
            />
          )}
        </Field>
        <Field label="Estado">
          {(control) => (
            <select
              {...control}
              value={status}
              onChange={(event) => {
                setPage(1);
                setStatus(event.target.value);
              }}
            >
              <option value="">Todos</option>
              <option value="active">Activos</option>
              <option value="inactive">Inactivos</option>
            </select>
          )}
        </Field>
        <Field label="Ordenar por">
          {(control) => (
            <select
              {...control}
              value={ordering}
              disabled={Boolean(search)}
              onChange={(event) => {
                setPage(1);
                setOrdering(event.target.value);
              }}
            >
              {ORDERINGS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>

      <ResourceView state={state} errorTitle="No se pudo cargar la lista de clientes" onRetry={reload} skeletonClassName="h-80">
        {(data) =>
          data.results.length === 0 ? (
            <EmptyState
              icon={Users}
              title={filtered ? "Ningún cliente coincide con la búsqueda" : "Aún no hay clientes"}
              description={filtered ? "Prueba con otro dato o quita el filtro de estado." : "Registra a tu primer cliente para poder agendarle citas."}
            />
          ) : (
            <>
              <Table caption="Clientes">
                <thead>
                  <tr>
                    <Th>Cliente</Th>
                    <Th>Contacto</Th>
                    <Th>Estado</Th>
                    <Th className="text-right">Acciones</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.results.map((customer) => (
                    <Tr key={customer.id}>
                      <Td>
                        <p className="m-0 font-semibold">{customer.full_name}</p>
                        <p className="m-0 text-muted">{customer.document_number ? `${customer.document_type || "Doc."} ${customer.document_number}` : "Sin documento"}</p>
                      </Td>
                      <Td>
                        <p className="m-0">{customer.phone || "—"}</p>
                        {customer.email && <p className="m-0 break-all text-muted">{customer.email}</p>}
                      </Td>
                      <Td>
                        <ActiveBadge active={customer.status === "active"} />
                      </Td>
                      <Td>
                        <div className="flex justify-end gap-1">
                          <Link
                            to={`/clientes/${customer.id}/historial`}
                            className={buttonStyles({ variant: "ghost", size: "sm" })}
                            aria-label={`Historial de ${customer.full_name}`}
                          >
                            <History className="size-4" aria-hidden="true" />
                            <span className="hidden lg:inline">Historial</span>
                          </Link>
                          {canWrite && (
                            <>
                              <Link
                                to={`/clientes/${customer.id}/editar`}
                                className={buttonStyles({ variant: "ghost", size: "sm" })}
                                aria-label={`Editar ${customer.full_name}`}
                              >
                                <Pencil className="size-4" aria-hidden="true" />
                              </Link>
                              <Button variant="ghost" size="sm" aria-label={`Eliminar ${customer.full_name}`} onClick={() => setToDelete(customer)}>
                                <Trash2 className="size-4" aria-hidden="true" />
                              </Button>
                            </>
                          )}
                        </div>
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
              <Pagination page={page} count={data.count} onPageChange={setPage} itemsLabel="clientes" />
            </>
          )
        }
      </ResourceView>

      {toDelete && (
        <ConfirmActionDialog
          title="Eliminar cliente"
          message={`Se eliminará a ${toDelete.full_name}. Si ya tiene citas o pagos no se podrá eliminar; en ese caso márcalo como inactivo desde «Editar».`}
          busy={busy}
          error={deleteError}
          onConfirm={() => void confirmDelete()}
          onClose={() => {
            setToDelete(null);
            setDeleteError(null);
          }}
        />
      )}
    </>
  );
}
