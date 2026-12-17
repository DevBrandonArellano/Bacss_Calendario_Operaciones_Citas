import { useCallback } from "react";
import { Link, useParams } from "react-router-dom";

import { BackLink } from "@/components/ui/BackLink";
import { buttonStyles } from "@/components/ui/buttonStyles";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { ResourceView } from "@/components/ui/ResourceView";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { getLabOrder } from "@/features/laboratory/api";
import { LAB_STATUS_TONE } from "@/features/laboratory/labRules";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { LAB_PROCESS_STATUS_LABELS, SAMPLE_STATUS_LABELS } from "@/types/laboratory";

export function LabOrderDetailPage() {
  const { id = "" } = useParams<{ id: string }>();
  const loader = useCallback(() => getLabOrder(id), [id]);
  const [state, reload] = useAsyncResource(loader);

  return (
    <>
      <BackLink to="/laboratorio/pedidos" label="Volver a pedidos" />
      <ResourceView state={state} errorTitle="No se pudo cargar el pedido" onRetry={reload} skeletonClassName="h-72">
        {(order) => (
          <>
            <PageHeader
              title={`Pedido de ${order.patient_name}`}
              description={`Solicitado por ${order.ordering_employee_name} el ${new Date(order.ordered_at).toLocaleDateString("es-EC")}.`}
              actions={<StatusBadge label={LAB_PROCESS_STATUS_LABELS[order.status]} tone={LAB_STATUS_TONE[order.status]} className="px-3 py-1 text-sm" />}
            />
            <Card>
              <h2 className="m-0 mb-4 text-lg font-semibold text-ink">Pruebas</h2>
              {order.tests.length === 0 ? (
                <p className="m-0 text-sm text-muted">Este pedido no tiene pruebas.</p>
              ) : (
                <Table caption={`Pruebas del pedido de ${order.patient_name}`}>
                  <thead>
                    <tr>
                      <Th>Código</Th>
                      <Th>Prueba</Th>
                      <Th>Muestra</Th>
                      <Th>Estado</Th>
                      <Th className="text-right">Acciones</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {order.tests.map((test) => (
                      <Tr key={test.id}>
                        <Td className="font-semibold">{test.test_code}</Td>
                        <Td>{test.test_name}</Td>
                        <Td className="text-muted">{test.sample ? `${test.sample.sample_type} · ${SAMPLE_STATUS_LABELS[test.sample.status]}` : "—"}</Td>
                        <Td>
                          <StatusBadge label={LAB_PROCESS_STATUS_LABELS[test.status]} tone={LAB_STATUS_TONE[test.status]} />
                        </Td>
                        <Td className="text-right">
                          <Link to={`/laboratorio/pruebas/${test.id}`} className={buttonStyles({ variant: "ghost", size: "sm" })} aria-label={`Gestionar ${test.test_name}`}>
                            Gestionar
                          </Link>
                        </Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </Card>
          </>
        )}
      </ResourceView>
    </>
  );
}
