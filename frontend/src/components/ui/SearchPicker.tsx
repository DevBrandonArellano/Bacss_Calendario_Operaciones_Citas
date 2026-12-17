import { Search, X } from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/Button";
import { SEARCH_DEBOUNCE_MS } from "@/hooks/useDebouncedValue";

const MIN_QUERY_LENGTH = 2;

export interface PickedOption {
  id: string;
  label: string;
}

export interface SearchPickerOption extends PickedOption {
  /** Segunda línea del resultado (documento, teléfono, cliente...). */
  detail?: string;
}

interface SearchPickerProps {
  /** Nombre del campo (etiqueta visible y nombre accesible del buscador). */
  label: string;
  /** Sustantivo en plural para los mensajes: «Buscando {noun}...». */
  noun: string;
  placeholder: string;
  value: PickedOption | null;
  onChange: (option: PickedOption | null) => void;
  search: (query: string) => Promise<SearchPickerOption[]>;
  error?: string | null;
  /** Ayuda bajo el buscador (p. ej. cómo registrar uno nuevo). */
  footer?: ReactNode;
  /** Oculta la etiqueta (sigue disponible para lectores) cuando un título ya la muestra. */
  hideLabel?: boolean;
}

/**
 * Elegir un registro buscándolo en el servidor (espera 300 ms entre pulsaciones), sin cargar
 * el listado completo: los <select> con la primera página dejaban fuera todo lo demás.
 */
export function SearchPicker({ label, noun, placeholder, value, onChange, search, error, footer, hideLabel }: SearchPickerProps) {
  const inputId = useId();
  const messageId = `${inputId}-msg`;
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchPickerOption[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < MIN_QUERY_LENGTH) {
      setResults([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(() => {
      search(trimmed)
        .then((options) => {
          if (cancelled) return;
          setResults(options);
          setSearchFailed(false);
        })
        .catch(() => {
          if (!cancelled) setSearchFailed(true);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, search]);

  if (value) {
    return (
      <div className="flex flex-col gap-1.5">
        <span className={hideLabel ? "sr-only" : "text-sm font-medium text-ink"}>{label}</span>
        <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-subtle px-4 py-3">
          <p className="m-0 min-w-0 truncate text-sm font-semibold text-ink">{value.label}</p>
          <Button size="sm" onClick={() => onChange(null)} aria-label={`Cambiar ${label.toLowerCase()}`}>
            <X className="size-4" aria-hidden="true" />
            Cambiar
          </Button>
        </div>
      </div>
    );
  }

  const showEmpty = !searching && !searchFailed && query.trim().length >= MIN_QUERY_LENGTH && results.length === 0;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className={hideLabel ? "sr-only" : "text-sm font-medium text-ink"}>
        {label}
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input
          id={inputId}
          type="search"
          className="w-full pl-9"
          placeholder={placeholder}
          autoComplete="off"
          value={query}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? messageId : undefined}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      <div aria-live="polite" className="text-sm text-muted empty:hidden">
        {searching && `Buscando ${noun}...`}
        {searchFailed && `No se pudo buscar ${noun}. Inténtalo de nuevo.`}
        {showEmpty && `No se encontraron ${noun} con ese dato.`}
      </div>

      {results.length > 0 && (
        <ul className="m-0 flex max-h-60 list-none flex-col divide-y divide-line overflow-y-auto rounded-xl border border-line bg-surface p-0">
          {results.map((option) => (
            <li key={option.id}>
              <button
                type="button"
                className="flex w-full flex-col items-start rounded-none border-0 bg-transparent px-4 py-2.5 text-left shadow-none hover:bg-subtle"
                onClick={() => {
                  onChange({ id: option.id, label: option.label });
                  setQuery("");
                  setResults([]);
                }}
              >
                <span className="text-sm font-semibold text-ink">{option.label}</span>
                {option.detail && <span className="text-xs text-muted">{option.detail}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}

      {error && (
        <p id={messageId} className="m-0 text-sm text-negative">
          {error}
        </p>
      )}
      {footer}
    </div>
  );
}
