import { Search } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { ResourceView } from "@/components/ui/ResourceView";
import { globalSearch } from "@/features/search/api";
import { searchResultDetail } from "@/features/search/searchRules";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { pluralize } from "@/lib/format";
import { SEARCH_RESULT_TYPE_LABELS, searchResultPath, type SearchResult, type SearchResultType } from "@/types/search";

const MIN_QUERY_LENGTH = 2;

/** Agrupa conservando el orden en que el backend devuelve cada tipo. */
function groupByType(results: SearchResult[]): [SearchResultType, SearchResult[]][] {
  const groups = new Map<SearchResultType, SearchResult[]>();
  for (const result of results) groups.set(result.type, [...(groups.get(result.type) ?? []), result]);
  return [...groups.entries()];
}

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  // La URL es la fuente de verdad: llegar a /buscar?q=B desde /buscar?q=A no desmonta la pantalla.
  const urlQuery = (searchParams.get("q") ?? "").trim();
  const [query, setQuery] = useState(urlQuery);
  const [tooShort, setTooShort] = useState(false);
  useEffect(() => setQuery(urlQuery), [urlQuery]);

  const loader = useCallback(() => globalSearch(urlQuery), [urlQuery]);
  const [state, reload] = useAsyncResource(loader, urlQuery.length >= MIN_QUERY_LENGTH);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = query.trim();
    setTooShort(trimmed.length < MIN_QUERY_LENGTH);
    if (trimmed.length < MIN_QUERY_LENGTH) return;
    if (trimmed === urlQuery) reload();
    else setSearchParams({ q: trimmed });
  }

  return (
    <>
      <PageHeader title="Búsqueda" description="Clientes, citas y registros de los módulos activos de tu empresa." />

      <Card className="mb-6">
        <form role="search" onSubmit={handleSubmit} noValidate className="flex flex-wrap items-start gap-3">
          <div className="min-w-64 flex-1">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Nombre, documento, placa, número de caso..."
              aria-label="Texto a buscar"
              aria-describedby={tooShort ? "search-too-short" : undefined}
              aria-invalid={tooShort || undefined}
              className="w-full"
            />
            {tooShort && (
              <p id="search-too-short" className="m-0 mt-1 text-sm text-negative">
                Escribe al menos {MIN_QUERY_LENGTH} caracteres.
              </p>
            )}
          </div>
          <Button variant="primary" type="submit">
            <Search className="size-4" aria-hidden="true" />
            Buscar
          </Button>
        </form>
      </Card>

      {urlQuery.length >= MIN_QUERY_LENGTH && (
        <ResourceView state={state} errorTitle="No se pudo completar la búsqueda" onRetry={reload} skeletonClassName="h-48">
          {(results) =>
            results.length === 0 ? (
              <EmptyState icon={Search} title="No se encontraron resultados." description={`Nada coincide con «${urlQuery}». Prueba con otra palabra.`} />
            ) : (
              <div className="flex flex-col gap-4">
                <p role="status" className="m-0 text-sm text-muted">
                  {pluralize(results.length, "resultado", "resultados")} para «{urlQuery}»
                </p>
                {groupByType(results).map(([type, items]) => (
                  <section key={type} aria-labelledby={`search-group-${type}`}>
                    <h2 id={`search-group-${type}`} className="m-0 mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
                      {SEARCH_RESULT_TYPE_LABELS[type]}
                    </h2>
                    <ul className="m-0 flex list-none flex-col divide-y divide-line rounded-card border border-line bg-surface p-0 shadow-card">
                      {items.map((result) => {
                        const path = searchResultPath(result);
                        const detail = searchResultDetail(result);
                        return (
                          <li key={`${result.type}-${result.id}`} className="px-4 py-3">
                            {path ? (
                              <Link to={path} className="font-semibold text-ink hover:text-brand">
                                {result.label}
                              </Link>
                            ) : (
                              <span className="font-semibold text-ink">{result.label}</span>
                            )}
                            {detail && <p className="m-0 mt-0.5 text-sm text-muted">{detail}</p>}
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
              </div>
            )
          }
        </ResourceView>
      )}
    </>
  );
}
