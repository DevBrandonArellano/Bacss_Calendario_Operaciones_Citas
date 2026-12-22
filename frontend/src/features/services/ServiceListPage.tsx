import { Briefcase, Pencil, Plus, Trash2 } from "lucide-react";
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
import { deleteService, listServices } from "@/features/services/api";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { errorMessage } from "@/lib/errors";
import { formatCurrency } from "@/lib/format";
import type { Service } from "@/types/service";

const ORDERINGS = [
  { value: "name", label: "Nombre (A-Z)" },
  { value: "-name", label: "Nombre (Z-A)" },
  { value: "price", label: "Precio (menor a mayor)" },
  { value: "-price", label: "Precio (mayor a menor)" },
  { value: "duration_minutes", label: "Duración (más cortos primero)" },
];

export function ServiceListPage() {
  const { can, organization } = useAuth();
  const canWrite = can("services:write");

  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [ordering, setOrdering] = useState("name");
  const loader = useCallback(() => listServices({ page, ordering, status: status || undefined }), [page, ordering, status]);
  const [state, reload] = useAsyncResource(loader);

  const [toDelete, setToDelete] = useState<Service | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function confirmDelete() {
    if (!toDelete) return;
    setBusy(true);
    setDeleteError(null);
    try {
      await deleteService(toDelete.id);
      setToDelete(null);
      reload();
    } catch (error) {
      setDeleteError(errorMessage(error, "No se pudo eliminar el servicio."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Servicios"
        description="Lo que ofreces: duración, precio y estado. La duración define cuánto ocupa cada cita en la agenda."
        actions={
          canWrite && (
            <Link to="/servicios/nuevo" className={buttonStyles({ variant: "primary" })}>
              <Plus className="size-4" aria-hidden="true" />
              Nuevo servicio
            </Link>
          )
        }
      />

      <div className="mb-4 grid max-w-xl gap-4 sm:grid-cols-2">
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

      <ResourceView state={state} errorTitle="No se pudo cargar la lista de servicios" onRetry={reload} skeletonClassName="h-80">
        {(data) =>
          data.results.length === 0 ? (
            <EmptyState
              icon={Briefcase}
              title={status ? "No hay servicios con ese estado" : "No se encontraron servicios"}
              description="Registra los servicios que ofreces para poder agendar citas."
            />
          ) : (
            <>
              <Table caption="Servicios">
                <thead>
                  <tr>
                    <Th>Nombre</Th>
                    <Th>Duración</Th>
                    <Th className="text-right">Precio</Th>
                    <Th>Estado</Th>
                    {canWrite && <Th className="text-right">Acciones</Th>}
                  </tr>
                </thead>
                <tbody>
                  {data.results.map((service) => (
                    <Tr key={service.id}>
                      <Td>
                        <p className="m-0 font-semibold">{service.name}</p>
                        {service.category && <p className="m-0 text-muted">{service.category}</p>}
                      </Td>
                      <Td className="whitespace-nowrap">{service.duration_minutes} min</Td>
                      <Td className="whitespace-nowrap text-right tabular-nums">{formatCurrency(service.price, organization?.currency)}</Td>
                      <Td>
                        <ActiveBadge active={service.status === "active"} />
                      </Td>
                      {canWrite && (
                        <Td>
                          <div className="flex justify-end gap-1">
                            <Link
                              to={`/servicios/${service.id}/editar`}
                              className={buttonStyles({ variant: "ghost", size: "sm" })}
                              aria-label={`Editar ${service.name}`}
                            >
                              <Pencil className="size-4" aria-hidden="true" />
                            </Link>
                            <Button variant="ghost" size="sm" aria-label={`Eliminar ${service.name}`} onClick={() => setToDelete(service)}>
                              <Trash2 className="size-4" aria-hidden="true" />
                            </Button>
                          </div>
                        </Td>
                      )}
                    </Tr>
                  ))}
                </tbody>
              </Table>
              <Pagination page={page} count={data.count} onPageChange={setPage} itemsLabel="servicios" />
            </>
          )
        }
      </ResourceView>

      {toDelete && (
        <ConfirmActionDialog
          title="Eliminar servicio"
          message={`Se eliminará «${toDelete.name}». Si ya tiene citas no se podrá eliminar; en ese caso márcalo como inactivo desde «Editar».`}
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
