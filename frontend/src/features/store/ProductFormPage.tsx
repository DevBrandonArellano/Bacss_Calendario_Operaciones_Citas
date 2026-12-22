import { useCallback, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { BackLink } from "@/components/ui/BackLink";
import { Button } from "@/components/ui/Button";
import { buttonStyles } from "@/components/ui/buttonStyles";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { ResourceView } from "@/components/ui/ResourceView";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { useAuth } from "@/features/auth/useAuth";
import { createProduct, createProductVariant, getProduct, listProductVariants, updateProduct } from "@/features/store/api";
import { formatAttributes, parseAttributes, validateProduct, type ProductErrors } from "@/features/store/storeRules";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { errorMessage } from "@/lib/errors";
import { formatCurrency } from "@/lib/format";
import { PRODUCT_STATUS_LABELS, type Product, type ProductInput, type ProductStatus } from "@/types/store";

const LIST_PATH = "/tienda/productos";
const STATUS_OPTIONS = Object.keys(PRODUCT_STATUS_LABELS) as ProductStatus[];

export function ProductFormPage({ mode }: { mode: "create" | "edit" }) {
  const { id } = useParams<{ id: string }>();
  const loader = useCallback(() => (mode === "edit" && id ? getProduct(id) : Promise.resolve(null)), [mode, id]);
  const [state, reload] = useAsyncResource(loader);

  return (
    <>
      <BackLink to={LIST_PATH} label="Volver a productos" />
      <PageHeader title={mode === "create" ? "Nuevo producto" : "Editar producto"} />
      <ResourceView state={state} errorTitle="No se pudo cargar el producto" onRetry={reload} skeletonClassName="h-96">
        {(product) => (
          <div className="flex max-w-3xl flex-col gap-6">
            <ProductForm key={product?.id ?? "new"} product={product} />
            {product && <VariantsCard product={product} />}
          </div>
        )}
      </ResourceView>
    </>
  );
}

function initialForm(product: Product | null): ProductInput {
  return {
    sku: product?.sku ?? "",
    name: product?.name ?? "",
    description: product?.description ?? "",
    category: product?.category ?? "",
    price: product?.price ?? "",
    cost: product?.cost ?? "",
    stock: product?.stock ?? 0,
    min_stock: product?.min_stock ?? 0,
    status: product?.status ?? "active",
  };
}

function ProductForm({ product }: { product: Product | null }) {
  const navigate = useNavigate();
  const [form, setForm] = useState<ProductInput>(() => initialForm(product));
  const [errors, setErrors] = useState<ProductErrors>({});
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  function update<K extends keyof ProductInput>(field: K, value: ProductInput[K]) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const payload: ProductInput = {
      ...form,
      sku: form.sku.trim().toUpperCase(),
      name: form.name.trim(),
      category: form.category.trim(),
      description: form.description.trim(),
      cost: form.cost === "" ? "0" : form.cost,
    };
    const found = validateProduct(form);
    setErrors(found);
    if (Object.keys(found).length > 0 || saving) return;
    setSaving(true);
    setServerError(null);
    try {
      if (product) {
        await updateProduct(product.id, payload);
        navigate(LIST_PATH);
      } else {
        const created = await createProduct(payload);
        // Al crear se queda en la edición para poder agregar variantes.
        navigate(`${LIST_PATH}/${created.id}/editar`);
      }
    } catch (err) {
      setServerError(errorMessage(err, "No se pudo guardar el producto."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      <Card className="flex flex-col gap-4">
        <h2 className="m-0 text-lg font-semibold text-ink">Producto</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="SKU" error={errors.sku}>
            {(control) => <input {...control} required autoComplete="off" className="uppercase" value={form.sku} onChange={(e) => update("sku", e.target.value)} />}
          </Field>
          <Field label="Nombre" error={errors.name}>
            {(control) => <input {...control} required value={form.name} onChange={(e) => update("name", e.target.value)} />}
          </Field>
          <Field label="Categoría">
            {(control) => <input {...control} value={form.category} onChange={(e) => update("category", e.target.value)} />}
          </Field>
          <Field label="Estado">
            {(control) => (
              <select {...control} value={form.status} onChange={(e) => update("status", e.target.value as ProductStatus)}>
                {STATUS_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {PRODUCT_STATUS_LABELS[option]}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Precio de venta" error={errors.price}>
            {(control) => <input {...control} type="number" inputMode="decimal" min="0" step="0.01" required value={form.price} onChange={(e) => update("price", e.target.value)} />}
          </Field>
          <Field label="Costo" hint="Para calcular margen; no se muestra al cliente." error={errors.cost}>
            {(control) => <input {...control} type="number" inputMode="decimal" min="0" step="0.01" value={form.cost} onChange={(e) => update("cost", e.target.value)} />}
          </Field>
          <Field label="Stock mínimo" hint="Por debajo se marca «Stock bajo»." error={errors.min_stock}>
            {(control) => <input {...control} type="number" inputMode="numeric" min="0" value={form.min_stock} onChange={(e) => update("min_stock", Number(e.target.value))} />}
          </Field>
        </div>
        <Field label="Descripción">
          {(control) => <textarea {...control} rows={3} value={form.description} onChange={(e) => update("description", e.target.value)} />}
        </Field>
      </Card>

      {serverError && (
        <p role="alert" className="form-error m-0">
          {serverError}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button variant="primary" type="submit" disabled={saving}>
          {saving ? "Guardando..." : product ? "Guardar cambios" : "Crear producto"}
        </Button>
        <Link to={LIST_PATH} className={buttonStyles()}>
          Cancelar
        </Link>
      </div>
    </form>
  );
}

function VariantsCard({ product }: { product: Product }) {
  const { can, organization } = useAuth();
  const canWrite = can("store:write");
  const loader = useCallback(() => listProductVariants({ product: product.id }), [product.id]);
  const [state, reload] = useAsyncResource(loader);

  const [sku, setSku] = useState("");
  const [attributesText, setAttributesText] = useState("");
  const [stock, setStock] = useState("0");
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const attributes = parseAttributes(attributesText);
  const stockValue = Number(stock);
  const errors = {
    sku: submitted && !sku.trim() ? "Escribe el SKU de la variante." : null,
    attributes: submitted && attributes === null ? "Usa el formato nombre=valor, separado por comas." : null,
    stock: submitted && !(Number.isInteger(stockValue) && stockValue >= 0) ? "El stock debe ser un entero, 0 o mayor." : null,
  };

  async function handleAdd(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!sku.trim() || attributes === null || !(Number.isInteger(stockValue) && stockValue >= 0) || saving) return;
    setSaving(true);
    setServerError(null);
    try {
      await createProductVariant({ product: product.id, sku: sku.trim().toUpperCase(), attributes, stock: stockValue, price_override: null });
      setSku("");
      setAttributesText("");
      setStock("0");
      setSubmitted(false);
      reload();
    } catch (err) {
      setServerError(errorMessage(err, "No se pudo agregar la variante."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="m-0 text-lg font-semibold text-ink">Variantes</h2>
      <p className="m-0 text-sm text-muted">Cada talla, color o presentación que se vende por separado. Los pedidos se hacen por variante.</p>
      <ResourceView state={state} errorTitle="No se pudieron cargar las variantes" onRetry={reload} skeletonClassName="h-24">
        {(data) =>
          data.results.length === 0 ? (
            <p className="m-0 text-sm text-muted">Sin variantes todavía: agrega al menos una para poder venderlo.</p>
          ) : (
            <Table caption={`Variantes de ${product.name}`}>
              <thead>
                <tr>
                  <Th>SKU</Th>
                  <Th>Atributos</Th>
                  <Th className="text-right">Stock</Th>
                  <Th className="text-right">Precio</Th>
                </tr>
              </thead>
              <tbody>
                {data.results.map((variant) => (
                  <Tr key={variant.id}>
                    <Td className="font-semibold">{variant.sku}</Td>
                    <Td>{formatAttributes(variant.attributes) || "—"}</Td>
                    <Td className="text-right tabular-nums">{variant.stock}</Td>
                    <Td className="whitespace-nowrap text-right tabular-nums">{formatCurrency(variant.price_override ?? product.price, organization?.currency)}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )
        }
      </ResourceView>

      {canWrite && (
        <form onSubmit={handleAdd} noValidate aria-label="Agregar variante" className="flex flex-col gap-4 border-t border-line pt-4">
          <div className="grid gap-4 sm:grid-cols-[1fr_2fr_8rem]">
            <Field label="SKU de la variante" error={errors.sku}>
              {(control) => <input {...control} required autoComplete="off" className="uppercase" value={sku} onChange={(e) => setSku(e.target.value)} />}
            </Field>
            <Field label="Atributos" hint="Ej.: talla=M, color=Rojo" error={errors.attributes}>
              {(control) => <input {...control} value={attributesText} onChange={(e) => setAttributesText(e.target.value)} />}
            </Field>
            <Field label="Stock inicial" error={errors.stock}>
              {(control) => <input {...control} type="number" inputMode="numeric" min="0" value={stock} onChange={(e) => setStock(e.target.value)} />}
            </Field>
          </div>
          {serverError && (
            <p role="alert" className="form-error m-0">
              {serverError}
            </p>
          )}
          <div>
            <Button type="submit" disabled={saving}>
              {saving ? "Agregando..." : "Agregar variante"}
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}
