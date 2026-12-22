import { HeartPulse, Pencil, Plus } from "lucide-react";
import { useCallback, useState } from "react";
import { Link } from "react-router-dom";

import { buttonStyles } from "@/components/ui/buttonStyles";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { ResourceView } from "@/components/ui/ResourceView";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { useAuth } from "@/features/auth/useAuth";
import { listPatients } from "@/features/laboratory/api";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { formatDateEs, parseISODate } from "@/lib/dates";
import { PATIENT_SEX_LABELS } from "@/types/laboratory";

export function PatientListPage() {
  const { can } = useAuth();
  const canWrite = can("laboratory:write");
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const search = useDebouncedValue(query.trim());
  const loader = useCallback(() => listPatients({ page, search: search || undefined }), [page, search]);
  const [state, reload] = useAsyncResource(loader);

  return (
    <>
      <PageHeader
        title="Pacientes"
        description="Personas a las que se les toman muestras y exámenes."
        actions={
          canWrite && (
            <Link to="/laboratorio/pacientes/nuevo" className={buttonStyles({ variant: "primary" })}>
              <Plus className="size-4" aria-hidden="true" />
              Nuevo paciente
            </Link>
          )
        }
      />

      <div className="mb-4 max-w-md">
        <Field label="Buscar" hint="Nombre, apellido o documento.">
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
      </div>

      <ResourceView state={state} errorTitle="No se pudo cargar la lista de pacientes" onRetry={reload} skeletonClassName="h-64">
        {(data) =>
          data.results.length === 0 ? (
            <EmptyState icon={HeartPulse} title={search ? "Ningún paciente coincide con la búsqueda." : "No hay pacientes registrados todavía."} />
          ) : (
            <>
              <Table caption="Pacientes">
                <thead>
                  <tr>
                    <Th>Nombre</Th>
                    <Th>Documento</Th>
                    <Th>Nacimiento</Th>
                    <Th>Sexo</Th>
                    {canWrite && <Th className="text-right">Acciones</Th>}
                  </tr>
                </thead>
                <tbody>
                  {data.results.map((patient) => {
                    const name = `${patient.first_name} ${patient.last_name}`;
                    return (
                      <Tr key={patient.id}>
                        <Td className="font-semibold">{name}</Td>
                        <Td>{patient.document_number || "—"}</Td>
                        <Td className="whitespace-nowrap">{patient.birth_date ? formatDateEs(parseISODate(patient.birth_date)) : "—"}</Td>
                        <Td>{patient.sex ? PATIENT_SEX_LABELS[patient.sex] : "—"}</Td>
                        {canWrite && (
                          <Td className="text-right">
                            <Link to={`/laboratorio/pacientes/${patient.id}/editar`} className={buttonStyles({ variant: "ghost", size: "sm" })} aria-label={`Editar ${name}`}>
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
              <Pagination page={page} count={data.count} onPageChange={setPage} itemsLabel="pacientes" />
            </>
          )
        }
      </ResourceView>
    </>
  );
}
