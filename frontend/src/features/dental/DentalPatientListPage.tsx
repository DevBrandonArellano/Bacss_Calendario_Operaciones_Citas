import { Plus, Smile } from "lucide-react";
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
import { listDentalRecords } from "@/features/dental/api";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { formatDateEs } from "@/lib/dates";
import { ARCHIVE_STATUS_LABELS } from "@/types/dental";

export const DENTAL_PATIENTS_PATH = "/odontologia/pacientes";

export function DentalPatientListPage() {
  const { can } = useAuth();
  const canOpen = can("dental_records:write");
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const search = useDebouncedValue(query.trim());
  const loader = useCallback(() => listDentalRecords({ page, search: search || undefined }), [page, search]);
  const [state, reload] = useAsyncResource(loader);

  return (
    <>
      <PageHeader
        title="Pacientes"
        description="Expedientes odontológicos de la empresa, con su número de historia clínica."
        actions={
          canOpen && (
            <Link to={`${DENTAL_PATIENTS_PATH}/nuevo`} className={buttonStyles({ variant: "primary" })}>
              <Plus className="size-4" aria-hidden="true" />
              Abrir expediente
            </Link>
          )
        }
      />

      <div className="mb-4 max-w-md">
        <Field label="Buscar" hint="Nombre, cédula o número de historia clínica.">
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
            <EmptyState
              icon={Smile}
              title={search ? "Ningún paciente coincide con la búsqueda." : "Todavía no hay expedientes abiertos."}
              description={search ? undefined : "Abre el expediente de un paciente registrado en Clientes para empezar su historia clínica."}
            />
          ) : (
            <>
              <Table caption="Expedientes odontológicos">
                <thead>
                  <tr>
                    <Th>HC</Th>
                    <Th>Paciente</Th>
                    <Th>Cédula</Th>
                    <Th>Expediente abierto</Th>
                    <Th>Estado</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.results.map((record) => (
                    <Tr key={record.id}>
                      <Td className="whitespace-nowrap font-mono">{record.clinical_record_number}</Td>
                      <Td className="font-semibold">
                        <Link to={`${DENTAL_PATIENTS_PATH}/${record.id}`} aria-label={`Ver ficha de ${record.customer_name}`}>
                          {record.customer_name}
                        </Link>
                      </Td>
                      <Td>{record.document_number || "—"}</Td>
                      <Td className="whitespace-nowrap">{formatDateEs(new Date(record.opened_at))}</Td>
                      <Td>
                        <StatusBadge
                          label={ARCHIVE_STATUS_LABELS[record.archive_status]}
                          tone={record.archive_status === "active" ? "success" : "neutral"}
                        />
                      </Td>
                    </Tr>
                  ))}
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
