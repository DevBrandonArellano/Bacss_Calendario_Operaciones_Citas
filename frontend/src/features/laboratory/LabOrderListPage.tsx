import { FlaskConical, Plus, Trash2 } from "lucide-react";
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
import { useAuth } from "@/features/auth/useAuth";
import { listEmployees } from "@/features/employees/api";
import { createLabOrder, listLabOrders } from "@/features/laboratory/api";
import { LAB_STATUS_TONE, validateTestRows } from "@/features/laboratory/labRules";
import { PatientPicker } from "@/features/laboratory/PatientPicker";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { errorMessage } from "@/lib/errors";
import { MAX_PAGE_SIZE, fetchAllPages } from "@/lib/pagination";
import { pluralize } from "@/lib/format";
import { LAB_PROCESS_STATUS_LABELS, type LabProcessStatus, type LabTestSpec } from "@/types/laboratory";

const EMPTY_TEST: LabTestSpec = { test_code: "", test_name: "" };
const STATUS_OPTIONS = Object.keys(LAB_PROCESS_STATUS_LABELS) as LabProcessStatus[];

export function LabOrderListPage() {
  const { can } = useAuth();
  const canWrite = can("laboratory:write");
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const loader = useCallback(() => listLabOrders({ page, status: status || undefined }), [page, status]);
  const [state, reload] = useAsyncResource(loader);

  return (
    <>
      <PageHeader title="Pedidos de laboratorio" description="Exámenes solicitados por paciente y su avance." />

      <div className="flex flex-col gap-6">
        {canWrite && <NewLabOrderCard />}

        <section aria-labelledby="lab-orders-heading" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 id="lab-orders-heading" className="m-0 text-lg font-semibold text-ink">
              Pedidos
            </h2>
            <div className="w-64">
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
                        {LAB_PROCESS_STATUS_LABELS[option]}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            </div>
          </div>

          <ResourceView state={state} errorTitle="No se pudo cargar la lista de pedidos" onRetry={reload} skeletonClassName="h-64">
            {(data) =>
              data.results.length === 0 ? (
                <EmptyState icon={FlaskConical} compact title={status ? "Ningún pedido en ese estado." : "No hay pedidos registrados todavía."} />
              ) : (
                <>
                  <Table caption="Pedidos de laboratorio">
                    <thead>
                      <tr>
                        <Th>Paciente</Th>
                        <Th>Solicita</Th>
                        <Th>Pruebas</Th>
                        <Th>Estado</Th>
                        <Th>Solicitado</Th>
                        <Th className="text-right">Detalle</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.results.map((order) => (
                        <Tr key={order.id}>
                          <Td className="font-semibold">{order.patient_name}</Td>
                          <Td>{order.ordering_employee_name}</Td>
                          <Td>
                            <span className="block">{pluralize(order.tests.length, "prueba", "pruebas")}</span>
                            <span className="block max-w-56 truncate text-xs text-muted">{order.tests.map((test) => test.test_code).join(", ")}</span>
                          </Td>
                          <Td>
                            <StatusBadge label={LAB_PROCESS_STATUS_LABELS[order.status]} tone={LAB_STATUS_TONE[order.status]} />
                          </Td>
                          <Td className="whitespace-nowrap text-muted">{new Date(order.ordered_at).toLocaleDateString("es-EC")}</Td>
                          <Td className="text-right">
                            <Link
                              to={`/laboratorio/pedidos/${order.id}`}
                              className={buttonStyles({ variant: "ghost", size: "sm" })}
                              aria-label={`Ver detalle del pedido de ${order.patient_name}`}
                            >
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

function NewLabOrderCard() {
  const navigate = useNavigate();
  const employeesLoader = useCallback(() => fetchAllPages((page) => listEmployees({ page, is_active: true, ordering: "first_name", page_size: MAX_PAGE_SIZE })), []);
  const [employees] = useAsyncResource(employeesLoader);

  const [patient, setPatient] = useState<PickedOption | null>(null);
  const [employeeId, setEmployeeId] = useState("");
  const [rows, setRows] = useState<LabTestSpec[]>([{ ...EMPTY_TEST }]);
  const [submitted, setSubmitted] = useState(false);
  const [creating, setCreating] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const { tests, error: testsError } = validateTestRows(rows);

  function updateRow(index: number, field: keyof LabTestSpec, value: string) {
    setRows((previous) => previous.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  }

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!patient || !employeeId || testsError || creating) return;
    setCreating(true);
    setServerError(null);
    try {
      const created = await createLabOrder({ patient_id: patient.id, ordering_employee_id: employeeId, tests });
      navigate(`/laboratorio/pedidos/${created.id}`);
    } catch (err) {
      setServerError(errorMessage(err, "No se pudo crear el pedido."));
      setCreating(false);
    }
  }

  return (
    <Card>
      <h2 id="new-lab-order-heading" className="m-0 mb-4 text-lg font-semibold text-ink">
        Nuevo pedido
      </h2>
      <form aria-labelledby="new-lab-order-heading" onSubmit={handleCreate} noValidate className="flex flex-col gap-4">
        <div className="grid gap-4 md:grid-cols-2">
          <PatientPicker value={patient} onChange={setPatient} error={submitted && !patient ? "Elige el paciente." : null} />
          <Field label="Profesional que solicita" error={submitted && !employeeId ? "Elige quién solicita el pedido." : null}>
            {(control) => (
              <select {...control} value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} disabled={employees.status !== "ready"}>
                <option value="">{employees.status === "loading" ? "Cargando..." : "Selecciona un profesional"}</option>
                {employees.status === "ready" &&
                  employees.data.results.map((employee) => (
                    <option key={employee.id} value={employee.id}>
                      {employee.full_name}
                    </option>
                  ))}
              </select>
            )}
          </Field>
        </div>

        <fieldset className="m-0 flex flex-col gap-3 rounded-xl border border-line p-4">
          <legend className="px-1 text-sm font-medium text-ink">Pruebas</legend>
          {rows.map((row, index) => (
            <div key={index} className="grid items-end gap-3 sm:grid-cols-[10rem_1fr_auto]">
              <Field label={`Código de la prueba ${index + 1}`}>
                {(control) => <input {...control} className="uppercase" value={row.test_code} onChange={(e) => updateRow(index, "test_code", e.target.value)} />}
              </Field>
              <Field label={`Nombre de la prueba ${index + 1}`}>
                {(control) => <input {...control} value={row.test_name} onChange={(e) => updateRow(index, "test_name", e.target.value)} />}
              </Field>
              <Button
                variant="ghost"
                disabled={rows.length === 1}
                onClick={() => setRows((previous) => previous.filter((_, i) => i !== index))}
                aria-label={`Quitar prueba ${index + 1}`}
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            </div>
          ))}
          <div>
            <Button size="sm" onClick={() => setRows((previous) => [...previous, { ...EMPTY_TEST }])}>
              <Plus className="size-4" aria-hidden="true" />
              Agregar otra prueba
            </Button>
          </div>
          {submitted && testsError && <p className="m-0 text-sm text-negative">{testsError}</p>}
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
