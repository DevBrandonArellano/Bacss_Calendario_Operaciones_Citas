import { CalendarCheck, CalendarX, DollarSign, UserPlus } from "lucide-react";
import { useCallback, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { ResourceView } from "@/components/ui/ResourceView";
import { StatCard } from "@/components/ui/StatCard";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { useAuth } from "@/features/auth/useAuth";
import { getGeneralReport, getModuleReport } from "@/features/reports/api";
import { MODULE_LABELS, defaultReportRange, hasModuleReport, rangeError, statusBars, summarizeModuleReport } from "@/features/reports/reportRules";
import { SimpleBarChart } from "@/features/reports/SimpleBarChart";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { cn } from "@/lib/cn";
import { formatDateEs, parseISODate } from "@/lib/dates";
import { formatCurrency } from "@/lib/format";
import { STATUS_LABELS } from "@/types/appointment";

interface Range {
  dateFrom: string;
  dateTo: string;
}

function rangeText({ dateFrom, dateTo }: Range): string {
  return `${formatDateEs(parseISODate(dateFrom))} al ${formatDateEs(parseISODate(dateTo))}`;
}

function ModuleReportPanel({ code, range, currency }: { code: string; range: Range; currency?: string }) {
  const loader = useCallback(() => getModuleReport(code, range.dateFrom, range.dateTo), [code, range]);
  const [state, reload] = useAsyncResource(loader);
  const title = MODULE_LABELS[code] ?? code;

  return (
    <ResourceView state={state} errorTitle="No se pudo cargar el reporte del módulo" onRetry={reload} skeletonClassName="h-48">
      {(report) => {
        const summary = summarizeModuleReport(code, report);
        if (!summary) return <p className="m-0 text-sm text-muted">Este módulo todavía no tiene un reporte que mostrar.</p>;
        return (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_2fr]">
            <div className="flex flex-col gap-4">
              <Card className="p-5">
                <p className="m-0 text-sm font-medium text-muted">{summary.entityLabel}</p>
                <p className="m-0 text-3xl font-bold text-ink tabular-nums">{summary.total}</p>
              </Card>
              {summary.closed !== null && (
                <Card className="p-5">
                  <p className="m-0 text-sm font-medium text-muted">Cerrados</p>
                  <p className="m-0 text-3xl font-bold text-ink tabular-nums">{summary.closed}</p>
                </Card>
              )}
              {summary.revenue !== null && (
                <Card className="p-5">
                  <p className="m-0 text-sm font-medium text-muted">Ingresos</p>
                  <p className="m-0 text-3xl font-bold text-ink tabular-nums">{formatCurrency(summary.revenue, currency)}</p>
                </Card>
              )}
            </div>
            <SimpleBarChart title={`${title}: ${summary.entityLabel.toLowerCase()} por estado`} data={summary.bars} />
          </div>
        );
      }}
    </ResourceView>
  );
}

export function ReportsPage() {
  const { activeModules, modulesLoaded, organization } = useAuth();
  const currency = organization?.currency;

  // Las fechas editadas solo se aplican con «Aplicar», para no consultar con fechas a medio escribir.
  const [draft, setDraft] = useState<Range>(() => defaultReportRange());
  const [range, setRange] = useState<Range>(draft);
  const [submitted, setSubmitted] = useState(false);
  const draftError = submitted ? rangeError(draft.dateFrom, draft.dateTo) : null;

  const loader = useCallback(() => getGeneralReport(range.dateFrom, range.dateTo), [range]);
  const [state, reload] = useAsyncResource(loader);
  const [moduleCode, setModuleCode] = useState<string | null>(null);
  const reportableModules = activeModules.filter(hasModuleReport);

  function apply(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (rangeError(draft.dateFrom, draft.dateTo)) return;
    setSubmitted(false);
    setRange({ ...draft });
  }

  return (
    <>
      <PageHeader title="Reportes" description={`Del ${rangeText(range)}.`} />

      <Card className="mb-6">
        <form onSubmit={apply} noValidate aria-label="Rango del reporte" className="flex flex-wrap items-end gap-4">
          <div className="w-44">
            <Field label="Desde" error={draftError}>
              {(control) => <input {...control} type="date" value={draft.dateFrom} onChange={(e) => setDraft({ ...draft, dateFrom: e.target.value })} />}
            </Field>
          </div>
          <div className="w-44">
            <Field label="Hasta">
              {(control) => <input {...control} type="date" value={draft.dateTo} onChange={(e) => setDraft({ ...draft, dateTo: e.target.value })} />}
            </Field>
          </div>
          <Button variant="primary" type="submit" className={draftError ? "mb-6" : undefined}>
            Aplicar
          </Button>
        </form>
      </Card>

      <ResourceView state={state} errorTitle="No se pudo cargar el reporte" onRetry={reload} skeletonClassName="h-72">
        {(report) => (
          <div className="flex flex-col gap-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label="Citas totales" value={report.appointments.total} icon={CalendarCheck} />
              <StatCard
                label="Tasa de cancelación"
                value={`${Math.round(report.cancellations.rate * 100)}%`}
                icon={CalendarX}
                detail={`${report.cancellations.cancelled} canceladas · ${report.cancellations.no_show} no asistieron`}
              />
              {report.customers && <StatCard label="Clientes nuevos" value={report.customers.new} icon={UserPlus} />}
              {report.revenue && <StatCard label="Ingresos" value={formatCurrency(report.revenue.total, currency)} icon={DollarSign} />}
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <SimpleBarChart
                title="Citas por estado"
                data={statusBars(report.appointments.by_status, STATUS_LABELS)}
                emptyMessage="No hubo citas en este rango."
              />
              {report.productivity && (
                <Card>
                  <h2 className="m-0 mb-4 text-base font-semibold text-ink">Productividad</h2>
                  {report.productivity.length === 0 ? (
                    <p className="m-0 rounded-xl bg-subtle px-4 py-6 text-center text-sm text-muted">Nadie completó citas en este rango.</p>
                  ) : (
                    <Table caption="Citas completadas por profesional">
                      <thead>
                        <tr>
                          <Th>Profesional</Th>
                          <Th className="text-right">Citas completadas</Th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.productivity.map((row) => (
                          <Tr key={row.employee_id}>
                            <Td>{row.employee_name}</Td>
                            <Td className="text-right tabular-nums">{row.completed}</Td>
                          </Tr>
                        ))}
                      </tbody>
                    </Table>
                  )}
                </Card>
              )}
            </div>
          </div>
        )}
      </ResourceView>

      {modulesLoaded && reportableModules.length > 0 && (
        <section aria-labelledby="module-reports-heading" className="mt-8 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="module-reports-heading" className="m-0 text-lg font-semibold text-ink">
              Reportes por módulo
            </h2>
            <div role="group" aria-label="Módulo" className="inline-flex flex-wrap gap-1 rounded-xl border border-line bg-surface p-1">
              {reportableModules.map((code) => (
                <button
                  key={code}
                  type="button"
                  aria-pressed={moduleCode === code}
                  onClick={() => setModuleCode(code)}
                  className={cn(
                    "min-h-8 rounded-lg border-0 px-3 py-1 text-sm font-medium shadow-none",
                    moduleCode === code ? "bg-brand text-on-brand hover:bg-brand-hover" : "bg-transparent text-muted hover:bg-subtle hover:text-ink"
                  )}
                >
                  {MODULE_LABELS[code] ?? code}
                </button>
              ))}
            </div>
          </div>
          {moduleCode ? (
            <ModuleReportPanel key={moduleCode} code={moduleCode} range={range} currency={currency} />
          ) : (
            <p className="m-0 text-sm text-muted">Elige un módulo para ver su reporte en el mismo rango de fechas.</p>
          )}
        </section>
      )}
    </>
  );
}
