import { expect, test } from "@playwright/test";

import { accessTokenOf, API_URL, readData, storageStateFor } from "../support";

test.use({ storageState: storageStateFor("dentist") });

function recordUrl() {
  return `/odontologia/pacientes/${readData().withRecord.recordId}`;
}

test.describe("Ficha del paciente", () => {
  test("Resumen: cabecera con HC y alergias destacadas", async ({ page }) => {
    const { withRecord } = readData();
    await page.goto(recordUrl());

    await expect(page.getByRole("heading", { name: withRecord.name })).toBeVisible();
    await expect(page.getByText(`HC ${withRecord.clinicalRecordNumber} · Cédula ${withRecord.document}`)).toBeVisible();
    await expect(page.getByRole("note", { name: "Alergias" })).toContainText("Látex");
    await expect(page.getByRole("tab", { name: "Resumen" })).toHaveAttribute("aria-selected", "true");
  });

  test("las pestañas se recorren con el teclado", async ({ page }) => {
    await page.goto(recordUrl());
    await page.getByRole("tab", { name: "Resumen" }).focus();

    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Antecedentes" })).toBeFocused();
    await expect(page.getByLabel("Antecedentes familiares")).toBeVisible();

    await page.keyboard.press("End");
    await expect(page.getByRole("tab", { name: "Documentos" })).toHaveAttribute("aria-selected", "true");

    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Resumen" })).toHaveAttribute("aria-selected", "true");
  });

  test("Antecedentes: guarda los cambios y persisten al recargar", async ({ page }) => {
    const history = `Diabetes tipo 2 (${readData().runId})`;
    await page.goto(recordUrl());
    await page.getByRole("tab", { name: "Antecedentes" }).click();

    await page.getByLabel("Antecedentes familiares").fill(history);
    await page.getByRole("textbox", { name: "Alergias" }).fill("Látex, anestesia con epinefrina");
    await page.getByRole("button", { name: "Guardar antecedentes" }).click();
    await expect(page.getByRole("status")).toHaveText("Antecedentes guardados.");
    // El aviso de alergias se actualiza sin recargar.
    await expect(page.getByRole("note", { name: "Alergias" })).toContainText("epinefrina");

    await page.reload();
    await page.getByRole("tab", { name: "Antecedentes" }).click();
    await expect(page.getByLabel("Antecedentes familiares")).toHaveValue(history);
  });

  test("Antecedentes: guardar sin cambios no llama al servidor", async ({ page }) => {
    await page.goto(recordUrl());
    await page.getByRole("tab", { name: "Antecedentes" }).click();
    let patched = false;
    page.on("request", (request) => {
      if (request.method() === "PATCH") patched = true;
    });

    await page.getByRole("button", { name: "Guardar antecedentes" }).click();

    await expect(page.getByRole("status")).toHaveText("No hay cambios por guardar.");
    expect(patched).toBe(false);
  });

  test("Documentos: sube un archivo al expediente y queda listado para descargar", async ({ page }) => {
    const name = `Radiografía panorámica ${readData().runId}`;
    await page.goto(recordUrl());
    await page.getByRole("tab", { name: "Documentos" }).click();

    await page.getByLabel("Nombre del documento").fill(name);
    await page.getByLabel("Archivo").setInputFiles({ name: "rx.png", mimeType: "image/png", buffer: Buffer.from("imagen-ficticia") });
    await page.getByRole("button", { name: "Subir documento" }).click();

    const download = page.getByRole("button", { name: `Descargar ${name}` });
    await expect(download).toBeVisible();
    const [file] = await Promise.all([page.waitForEvent("download"), download.click()]);
    expect(await file.failure()).toBeNull();
  });

  test("abrir la ficha queda en la auditoría sin copiar datos clínicos", async ({ page, request }) => {
    const { withRecord } = readData();
    await page.goto(recordUrl());
    await expect(page.getByRole("heading", { name: withRecord.name })).toBeVisible();

    const response = await request.get(`${API_URL}/audit-logs/`, {
      headers: { Authorization: `Bearer ${accessTokenOf("dentalAdmin")}` },
      params: { entity_type: "DentalRecord", entity_id: withRecord.recordId, action: "read" },
    });
    expect(response.status()).toBe(200);
    const body = (await response.json()) as { results: unknown[] };
    expect(body.results.length).toBeGreaterThan(0);
    expect(JSON.stringify(body)).not.toContain("Látex");
  });
});
