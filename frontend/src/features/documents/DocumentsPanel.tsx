import { Download, FileText } from "lucide-react";
import { type FormEvent, useCallback, useRef, useState } from "react";

import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { ResourceView } from "@/components/ui/ResourceView";
import { useAuth } from "@/features/auth/useAuth";
import { downloadDocument, listDocuments, uploadDocument } from "@/features/documents/api";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { errorMessage } from "@/lib/errors";
import { OWNER_WRITE_PERMISSION } from "@/lib/ownerPermissions";
import type { Document as DocumentRecord, DocumentOwnerType } from "@/types/document";

interface DocumentsPanelProps {
  ownerType: DocumentOwnerType;
  ownerId: string;
}

/** Documentos de un registro (cliente, caso, orden...): listado, descarga y subida si hay permiso. */
export function DocumentsPanel({ ownerType, ownerId }: DocumentsPanelProps) {
  const { can } = useAuth();
  const canWrite = can(OWNER_WRITE_PERMISSION[ownerType]);
  const loader = useCallback(() => listDocuments(ownerType, ownerId), [ownerType, ownerId]);
  const [state, reload] = useAsyncResource(loader);

  const formRef = useRef<HTMLFormElement>(null);
  const [name, setName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  async function handleUpload(event: FormEvent) {
    event.preventDefault();
    if (!file) return;
    setUploading(true);
    setActionError(null);
    try {
      await uploadDocument(ownerType, ownerId, name.trim() || file.name, file);
      setName("");
      setFile(null);
      // El <input type="file"> no es controlable: sin reset seguía mostrando el archivo ya subido.
      formRef.current?.reset();
      reload();
    } catch (error) {
      setActionError(errorMessage(error, "No se pudo subir el documento."));
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(doc: DocumentRecord) {
    setActionError(null);
    try {
      await downloadDocument(doc.id, doc.name);
    } catch (error) {
      setActionError(errorMessage(error, "No se pudo descargar el documento."));
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <ResourceView state={state} errorTitle="No se pudo cargar la lista de documentos" onRetry={reload} skeletonClassName="h-20">
        {(data) =>
          data.results.length === 0 ? (
            <p className="m-0 text-sm text-muted">Sin documentos registrados todavía.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col divide-y divide-line p-0">
              {data.results.map((doc) => (
                <li key={doc.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <FileText className="size-4 shrink-0 text-muted" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-ink">{doc.name}</span>
                      <span className="block text-xs text-muted">{new Date(doc.created_at).toLocaleDateString("es-EC")}</span>
                    </span>
                  </span>
                  <Button size="sm" variant="ghost" onClick={() => void handleDownload(doc)} aria-label={`Descargar ${doc.name}`}>
                    <Download className="size-4" aria-hidden="true" />
                    Descargar
                  </Button>
                </li>
              ))}
            </ul>
          )
        }
      </ResourceView>

      {actionError && (
        <p role="alert" className="form-error m-0">
          {actionError}
        </p>
      )}

      {canWrite && (
        <form ref={formRef} onSubmit={handleUpload} aria-label="Subir documento" className="flex flex-col gap-3 border-t border-line pt-4">
          <Field label="Nombre del documento" hint="Si lo dejas vacío se usa el nombre del archivo.">
            {(control) => <input {...control} value={name} onChange={(e) => setName(e.target.value)} />}
          </Field>
          <Field label="Archivo">
            {(control) => <input {...control} type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />}
          </Field>
          <div>
            <Button type="submit" disabled={uploading || !file}>
              {uploading ? "Subiendo..." : "Subir documento"}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
