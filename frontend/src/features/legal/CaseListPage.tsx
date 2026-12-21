import { Scale } from "lucide-react";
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
import { listEmployees } from "@/features/employees/api";
import { createLegalCase, listLegalCases } from "@/features/legal/api";
import { CASE_STATUS_TONE, PRIORITY_TONE, validateNewCase, type NewCaseErrors } from "@/features/legal/legalRules";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { errorMessage } from "@/lib/errors";
import { MAX_PAGE_SIZE, fetchAllPages } from "@/lib/pagination";
import { CASE_PRIORITY_LABELS, LEGAL_CASE_STATUS_LABELS, type CasePriority, type LegalCaseStatus } from "@/types/legal";

const STATUS_OPTIONS = Object.keys(LEGAL_CASE_STATUS_LABELS) as LegalCaseStatus[];
const PRIORITY_OPTIONS = Object.keys(CASE_PRIORITY_LABELS) as CasePriority[];

export function CaseListPage() {
  const { can } = useAuth();
  const canWrite = can("legal:write");
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const search = useDebouncedValue(query.trim());
  const loader = useCallback(() => listLegalCases({ page, status: status || undefined, search: search || undefined }), [page, status, search]);
  const [state, reload] = useAsyncResource(loader);

  return (
    <>
      <PageHeader title="Casos legales" description="Expedientes con su cliente, abogado responsable y estado." />

      <div className="flex flex-col gap-6">
        {canWrite && <NewCaseCard />}

        <section aria-labelledby="cases-heading" className="flex flex-col gap-3">
          <h2 id="cases-heading" className="m-0 text-lg font-semibold text-ink">
            Casos
          </h2>
          <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
            <Field label="Buscar" hint="Número, tipo o cliente.">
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
                      {LEGAL_CASE_STATUS_LABELS[option]}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </div>

          <ResourceView state={state} errorTitle="No se pudo cargar la lista de casos" onRetry={reload} skeletonClassName="h-64">
            {(data) =>
              data.results.length === 0 ? (
                <EmptyState icon={Scale} compact title={status || search ? "Ningún caso coincide con el filtro." : "No hay casos registrados todavía."} />
              ) : (
                <>
                  <Table caption="Casos legales">
                    <thead>
                      <tr>
                        <Th>Número</Th>
                        <Th>Cliente</Th>
                        <Th>Tipo</Th>
                        <Th>Responsable</Th>
                        <Th>Prioridad</Th>
                        <Th>Estado</Th>
                        <Th className="text-right">Detalle</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.results.map((legalCase) => (
                        <Tr key={legalCase.id}>
                          <Td className="whitespace-nowrap font-semibold">{legalCase.case_number}</Td>
                          <Td>{legalCase.customer_name}</Td>
                          <Td>{legalCase.case_type}</Td>
                          <Td>{legalCase.responsible_lawyer_name}</Td>
                          <Td>
                            <StatusBadge label={CASE_PRIORITY_LABELS[legalCase.priority]} tone={PRIORITY_TONE[legalCase.priority]} />
                          </Td>
                          <Td>
                            <StatusBadge label={LEGAL_CASE_STATUS_LABELS[legalCase.status]} tone={CASE_STATUS_TONE[legalCase.status]} />
                          </Td>
                          <Td className="text-right">
                            <Link to={`/legal/casos/${legalCase.id}`} className={buttonStyles({ variant: "ghost", size: "sm" })} aria-label={`Ver detalle del caso ${legalCase.case_number}`}>
                              Ver detalle
                            </Link>
                          </Td>
                        </Tr>
                      ))}
                    </tbody>
                  </Table>
                  <Pagination page={page} count={data.count} onPageChange={setPage} itemsLabel="casos" />
                </>
              )
            }
          </ResourceView>
        </section>
      </div>
    </>
  );
}

function NewCaseCard() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const lawyersLoader = useCallback(() => fetchAllPages((page) => listEmployees({ page, is_active: true, ordering: "first_name", page_size: MAX_PAGE_SIZE })), []);
  const [lawyers] = useAsyncResource(lawyersLoader);

  const [caseNumber, setCaseNumber] = useState("");
  const [caseType, setCaseType] = useState("");
  const [customer, setCustomer] = useState<PickedOption | null>(null);
  const [lawyerId, setLawyerId] = useState("");
  const [priority, setPriority] = useState<CasePriority>("medium");
  const [description, setDescription] = useState("");
  const [errors, setErrors] = useState<NewCaseErrors>({});
  const [creating, setCreating] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    const found = validateNewCase({ case_number: caseNumber, case_type: caseType, customerId: customer?.id ?? null, lawyerId });
    setErrors(found);
    if (Object.keys(found).length > 0 || !customer || creating) return;
    setCreating(true);
    setServerError(null);
    try {
      const created = await createLegalCase({
        case_number: caseNumber.trim(),
        customer_id: customer.id,
        case_type: caseType.trim(),
        responsible_lawyer_id: lawyerId,
        priority,
        description: description.trim(),
      });
      navigate(`/legal/casos/${created.id}`);
    } catch (err) {
      setServerError(errorMessage(err, "No se pudo crear el caso."));
      setCreating(false);
    }
  }

  return (
    <Card>
      <h2 id="new-case-heading" className="m-0 mb-4 text-lg font-semibold text-ink">
        Nuevo caso
      </h2>
      <form aria-labelledby="new-case-heading" onSubmit={handleCreate} noValidate className="flex flex-col gap-4">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Número de caso" error={errors.case_number}>
            {(control) => <input {...control} required autoComplete="off" value={caseNumber} onChange={(e) => setCaseNumber(e.target.value)} />}
          </Field>
          <Field label="Tipo de caso" hint="Por ejemplo: civil, laboral, penal." error={errors.case_type}>
            {(control) => <input {...control} required value={caseType} onChange={(e) => setCaseType(e.target.value)} />}
          </Field>
          <CustomerPicker value={customer} onChange={setCustomer} canRegister={can("customers:write")} error={errors.customer} />
          <Field label="Abogado responsable" error={errors.lawyer}>
            {(control) => (
              <select {...control} value={lawyerId} onChange={(e) => setLawyerId(e.target.value)} disabled={lawyers.status !== "ready"}>
                <option value="">{lawyers.status === "loading" ? "Cargando..." : "Selecciona un abogado"}</option>
                {lawyers.status === "ready" &&
                  lawyers.data.results.map((lawyer) => (
                    <option key={lawyer.id} value={lawyer.id}>
                      {lawyer.full_name}
                    </option>
                  ))}
              </select>
            )}
          </Field>
          <Field label="Prioridad">
            {(control) => (
              <select {...control} value={priority} onChange={(e) => setPriority(e.target.value as CasePriority)}>
                {PRIORITY_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {CASE_PRIORITY_LABELS[option]}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
        <Field label="Descripción">
          {(control) => <textarea {...control} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />}
        </Field>
        {serverError && (
          <p role="alert" className="form-error m-0">
            {serverError}
          </p>
        )}
        <div>
          <Button variant="primary" type="submit" disabled={creating}>
            {creating ? "Creando..." : "Crear caso"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
