import { Clock, Pencil, Plus, Trash2, UserCog } from "lucide-react";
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
import { listBranches } from "@/features/branches/api";
import { useAuth } from "@/features/auth/useAuth";
import { deleteEmployee, listEmployees } from "@/features/employees/api";
import { ownerKey } from "@/features/scheduling/schedulingRules";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { errorMessage } from "@/lib/errors";
import { pluralize } from "@/lib/format";
import { fetchAllPages } from "@/lib/pagination";
import type { Branch } from "@/types/branch";
import type { Employee } from "@/types/service";

type StatusFilter = "active" | "inactive" | "all";

const STATUS_PARAM: Record<StatusFilter, boolean | undefined> = { active: true, inactive: false, all: undefined };

export function EmployeeListPage() {
  const { can } = useAuth();
  const canWrite = can("employees:write");
  const canSeeSchedules = can("scheduling:read");

  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<StatusFilter>("active");
  const loader = useCallback(async () => {
    const [employees, branches] = await Promise.all([
      listEmployees({ page, ordering: "last_name", is_active: STATUS_PARAM[status] }),
      fetchAllPages((branchPage) => listBranches({ page: branchPage })),
    ]);
    return { employees, branches: branches.results };
  }, [page, status]);
  const [state, reload] = useAsyncResource(loader);

  const [toDelete, setToDelete] = useState<Employee | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function confirmDelete() {
    if (!toDelete) return;
    setBusy(true);
    setDeleteError(null);
    try {
      await deleteEmployee(toDelete.id);
      setToDelete(null);
      reload();
    } catch (error) {
      setDeleteError(errorMessage(error, "No se pudo eliminar el profesional."));
    } finally {
      setBusy(false);
    }
  }

  const newButton = canWrite && (
    <Link to="/profesionales/nuevo" className={buttonStyles({ variant: "primary" })}>
      <Plus className="size-4" aria-hidden="true" />
      Nuevo profesional
    </Link>
  );

  return (
    <>
      <PageHeader title="Profesionales" description="Quién atiende, en qué sucursal y qué servicios puede prestar." actions={newButton} />

      <div className="mb-4 max-w-xs">
        <Field label="Estado">
          {(control) => (
            <select
              {...control}
              value={status}
              onChange={(event) => {
                setPage(1);
                setStatus(event.target.value as StatusFilter);
              }}
            >
              <option value="active">Activos</option>
              <option value="inactive">Inactivos</option>
              <option value="all">Todos</option>
            </select>
          )}
        </Field>
      </div>

      <ResourceView state={state} errorTitle="No se pudo cargar la lista de profesionales" onRetry={reload} skeletonClassName="h-80">
        {({ employees, branches }) =>
          employees.results.length === 0 ? (
            <EmptyState
              icon={UserCog}
              title={status === "active" ? "Aún no hay profesionales activos" : "No hay profesionales con ese estado"}
              description="Los profesionales son quienes atienden las citas. Registra al menos uno con su horario para empezar a agendar."
            />
          ) : (
            <>
              <Table caption="Profesionales">
                <thead>
                  <tr>
                    <Th>Nombre</Th>
                    <Th>Sucursal</Th>
                    <Th>Servicios</Th>
                    <Th>Estado</Th>
                    <Th className="text-right">Acciones</Th>
                  </tr>
                </thead>
                <tbody>
                  {employees.results.map((employee) => (
                    <Tr key={employee.id}>
                      <Td>
                        <p className="m-0 font-semibold">{employee.full_name}</p>
                        {employee.specialty && <p className="m-0 text-muted">{employee.specialty}</p>}
                      </Td>
                      <Td className="whitespace-nowrap">{branchName(branches, employee.branch)}</Td>
                      <Td className="whitespace-nowrap">{pluralize(employee.services.length, "servicio", "servicios")}</Td>
                      <Td>
                        <ActiveBadge active={employee.is_active} />
                      </Td>
                      <Td>
                        <div className="flex justify-end gap-1">
                          {canSeeSchedules && (
                            <Link
                              to={`/horarios?de=${ownerKey({ kind: "employee", id: employee.id })}`}
                              className={buttonStyles({ variant: "ghost", size: "sm" })}
                              aria-label={`Horario de ${employee.full_name}`}
                            >
                              <Clock className="size-4" aria-hidden="true" />
                              <span className="hidden lg:inline">Horario</span>
                            </Link>
                          )}
                          {canWrite && (
                            <>
                              <Link
                                to={`/profesionales/${employee.id}/editar`}
                                className={buttonStyles({ variant: "ghost", size: "sm" })}
                                aria-label={`Editar ${employee.full_name}`}
                              >
                                <Pencil className="size-4" aria-hidden="true" />
                              </Link>
                              <Button variant="ghost" size="sm" aria-label={`Eliminar ${employee.full_name}`} onClick={() => setToDelete(employee)}>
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
              <Pagination page={page} count={employees.count} onPageChange={setPage} itemsLabel="profesionales" />
            </>
          )
        }
      </ResourceView>

      {toDelete && (
        <ConfirmActionDialog
          title="Eliminar profesional"
          message={`Se eliminará a ${toDelete.full_name}. Si ya tiene citas no se podrá eliminar; en ese caso desactívalo desde «Editar».`}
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

function branchName(branches: Branch[], branchId: string | null): string {
  if (!branchId) return "Sin sucursal fija";
  return branches.find((branch) => branch.id === branchId)?.name ?? "Sucursal no disponible";
}
