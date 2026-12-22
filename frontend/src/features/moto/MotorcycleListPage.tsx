import { Bike, History, Pencil, Plus } from "lucide-react";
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
import { listMotorcycles } from "@/features/moto/api";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useAsyncResource } from "@/hooks/useAsyncResource";

export function MotorcycleListPage() {
  const { can } = useAuth();
  const canWrite = can("moto:write");
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const search = useDebouncedValue(query.trim());
  const loader = useCallback(() => listMotorcycles({ page, search: search || undefined }), [page, search]);
  const [state, reload] = useAsyncResource(loader);

  return (
    <>
      <PageHeader
        title="Motos"
        description="Vehículos de tus clientes con su historial de servicios."
        actions={
          canWrite && (
            <Link to="/motos/nueva" className={buttonStyles({ variant: "primary" })}>
              <Plus className="size-4" aria-hidden="true" />
              Nueva moto
            </Link>
          )
        }
      />

      <div className="mb-4 max-w-md">
        <Field label="Buscar" hint="Placa, marca, modelo o dueño.">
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

      <ResourceView state={state} errorTitle="No se pudo cargar la lista de motos" onRetry={reload} skeletonClassName="h-64">
        {(data) =>
          data.results.length === 0 ? (
            <EmptyState
              icon={Bike}
              title={search ? "Ninguna moto coincide con la búsqueda." : "No hay motos registradas todavía."}
              description={search ? undefined : "Registra la moto de un cliente para llevar su historial."}
            />
          ) : (
            <>
              <Table caption="Motos registradas">
                <thead>
                  <tr>
                    <Th>Placa</Th>
                    <Th>Marca / Modelo</Th>
                    <Th>Dueño</Th>
                    <Th>Año</Th>
                    <Th className="text-right">Kilometraje</Th>
                    <Th className="text-right">Acciones</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.results.map((motorcycle) => (
                    <Tr key={motorcycle.id}>
                      <Td className="whitespace-nowrap font-semibold">{motorcycle.plate}</Td>
                      <Td>
                        {motorcycle.brand} {motorcycle.model}
                      </Td>
                      <Td>{motorcycle.customer_name}</Td>
                      <Td>{motorcycle.year ?? "—"}</Td>
                      <Td className="whitespace-nowrap text-right tabular-nums">{motorcycle.mileage.toLocaleString("es-EC")} km</Td>
                      <Td className="whitespace-nowrap text-right">
                        <Link
                          to={`/motos/${motorcycle.id}/historial`}
                          className={buttonStyles({ variant: "ghost", size: "sm" })}
                          aria-label={`Historial de ${motorcycle.plate}`}
                        >
                          <History className="size-4" aria-hidden="true" />
                          Historial
                        </Link>
                        {canWrite && (
                          <Link
                            to={`/motos/${motorcycle.id}/editar`}
                            className={buttonStyles({ variant: "ghost", size: "sm" })}
                            aria-label={`Editar ${motorcycle.plate}`}
                          >
                            <Pencil className="size-4" aria-hidden="true" />
                            Editar
                          </Link>
                        )}
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
              <Pagination page={page} count={data.count} onPageChange={setPage} itemsLabel="motos" />
            </>
          )
        }
      </ResourceView>
    </>
  );
}
