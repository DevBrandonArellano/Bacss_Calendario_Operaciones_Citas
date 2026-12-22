import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";

import { PageHeader } from "@/components/ui/PageHeader";
import { ResourceView } from "@/components/ui/ResourceView";
import { listBranches } from "@/features/branches/api";
import { listEmployees } from "@/features/employees/api";
import { useAuth } from "@/features/auth/useAuth";
import { BlocksPanel } from "@/features/scheduling/BlocksPanel";
import { WeeklySchedulePanel } from "@/features/scheduling/WeeklySchedulePanel";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { useBusinessNow } from "@/hooks/useBusinessNow";
import { cn } from "@/lib/cn";
import { MAX_PAGE_SIZE, fetchAllPages } from "@/lib/pagination";

const TABS = [
  { id: "semanal", label: "Horario semanal" },
  { id: "bloqueos", label: "Bloqueos y ausencias" },
] as const;
type TabId = (typeof TABS)[number]["id"];
const TAB_PARAM = "vista";
const OWNER_PARAM = "de";

async function loadDirectory() {
  const [branches, employees] = await Promise.all([
    fetchAllPages((page) => listBranches({ page })),
    fetchAllPages((page) => listEmployees({ page, page_size: MAX_PAGE_SIZE, is_active: true })),
  ]);
  return {
    branches: branches.results.filter((branch) => branch.is_active),
    employees: employees.results,
  };
}

/** Configuración de horarios laborales, descansos y bloqueos (antes solo por API/admin). */
export function SchedulesPage() {
  const { can, organization } = useAuth();
  const canWrite = can("scheduling:write");
  const today = useBusinessNow(organization?.timezone).date;

  const [params, setParams] = useSearchParams();
  const tab: TabId = params.get(TAB_PARAM) === "bloqueos" ? "bloqueos" : "semanal";

  const loader = useCallback(loadDirectory, []);
  const [directory, reload] = useAsyncResource(loader);

  return (
    <>
      <PageHeader
        title="Horarios"
        description={
          canWrite
            ? "Define cuándo atiende cada sucursal y cada profesional, sus descansos y los días que no se reciben citas."
            : "Consulta cuándo atiende cada sucursal y cada profesional. Solo administración y recepción pueden cambiarlos."
        }
      />

      <div role="group" aria-label="Sección de horarios" className="mb-6 inline-flex max-w-full overflow-x-auto rounded-xl border border-line bg-subtle p-1">
        {TABS.map((option) => {
          const selected = option.id === tab;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={selected}
              onClick={() => setParams(option.id === "semanal" ? {} : { [TAB_PARAM]: option.id }, { replace: true })}
              className={cn(
                "min-h-8 whitespace-nowrap rounded-lg border-0 px-3 py-1 text-sm font-medium shadow-none transition-colors",
                selected ? "bg-surface text-ink shadow-card hover:bg-surface" : "bg-transparent text-muted hover:text-ink"
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      <ResourceView state={directory} errorTitle="No se pudieron cargar sucursales y profesionales" onRetry={reload} skeletonClassName="h-96">
        {({ branches, employees }) =>
          tab === "semanal" ? (
            <WeeklySchedulePanel branches={branches} employees={employees} canWrite={canWrite} initialOwnerKey={params.get(OWNER_PARAM)} />
          ) : (
            <BlocksPanel branches={branches} employees={employees} canWrite={canWrite} today={today} />
          )
        }
      </ResourceView>
    </>
  );
}
