import fs from "node:fs";
import path from "node:path";

import { expect, type Page } from "@playwright/test";

export const API_URL = process.env.E2E_API_URL ?? "http://localhost:8000/api";
export const DEMO_PASSWORD = "Demo1234!";
export const AUTH_DIR = path.join(import.meta.dirname, ".auth");
export const DATA_FILE = path.join(AUTH_DIR, "data.json");

/** Usuarios del seed demo (todos ficticios), uno por empresa y rol que se prueba. */
export const USERS = {
  motorsAdmin: "admin@motorsecuador.demo",
  labAdmin: "admin@laboratorioabc.demo",
  labProfessional: "bioquimica@laboratorioabc.demo",
  storeAdmin: "admin@urbanstore.demo",
  legalAdmin: "admin@estudioxyz.demo",
  dentalAdmin: "admin@sonrisa.demo",
  dentist: "odontologa@sonrisa.demo",
  reception: "recepcion@sonrisa.demo",
} as const;

export type Role = keyof typeof USERS;

export const storageStateFor = (role: Role) => path.join(AUTH_DIR, `${role}.json`);

/** Token de acceso guardado de un rol, para preparar datos o comprobar efectos directamente en la API. */
export function accessTokenOf(role: Role): string {
  const state = JSON.parse(fs.readFileSync(storageStateFor(role), "utf-8")) as {
    origins: { localStorage: { name: string; value: string }[] }[];
  };
  return state.origins[0].localStorage.find((item) => item.name === "oc_access_token")?.value ?? "";
}

export const authHeader = (role: Role) => ({ Authorization: `Bearer ${accessTokenOf(role)}` });

export interface PatientFixture {
  id: string;
  name: string;
  document: string;
}

/** Datos creados en la preparación, únicos por corrida para que las pruebas se puedan repetir. */
export interface E2EData {
  runId: string;
  adult: PatientFixture;
  minor: PatientFixture;
  forDuplicate: PatientFixture;
  /** Ya tiene expediente abierto (vía API) para probar antecedentes, documentos y pestañas. */
  withRecord: PatientFixture & { recordId: string; clinicalRecordNumber: string };
}

export function readData(): E2EData {
  return JSON.parse(fs.readFileSync(DATA_FILE, "utf-8")) as E2EData;
}

/** Sufijo único por prueba para nombres que deben poder repetirse entre corridas. */
export function uniqueSuffix(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

/** Cédula ficticia de 10 dígitos (no valida el dígito verificador). */
export function randomDocument(): string {
  return String(Math.floor(1_000_000_000 + Math.random() * 8_999_999_999));
}

/** Elige un cliente en un buscador con búsqueda en servidor (SearchPicker). */
export async function pickCustomer(page: Page, name: string, label = "Cliente") {
  await page.getByLabel(label, { exact: true }).fill(name);
  await page.getByRole("button", { name: new RegExp(name) }).click();
}

export function mainNav(page: Page) {
  return page.getByRole("navigation", { name: "Principal" });
}

/** Espera la cabecera de la pantalla (h1): confirma que cargó sin error de permisos ni de red. */
export async function expectPage(page: Page, title: string | RegExp) {
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
}

const HOLIDAYS_MM_DD = new Set(["12-25", "01-01"]);

/**
 * Día laborable (lunes a viernes, sin feriados del seed) entre `minDaysAhead` y `minDaysAhead + spread`,
 * elegido al azar para que corridas repetidas no agoten los horarios de un mismo día.
 */
export function futureWeekday(minDaysAhead = 2, spread = 20): string {
  const date = new Date();
  date.setDate(date.getDate() + minDaysAhead + Math.floor(Math.random() * spread));
  for (;;) {
    const iso = toLocalISO(date);
    const weekend = date.getDay() === 0 || date.getDay() === 6;
    if (!weekend && !HOLIDAYS_MM_DD.has(iso.slice(5))) return iso;
    date.setDate(date.getDate() + 1);
  }
}

export function toLocalISO(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Confirma una acción en el diálogo de confirmación de la app (no es un `window.confirm`). */
export async function confirmDialog(page: Page, title: string | RegExp, confirmLabel: string | RegExp) {
  const dialog = page.getByRole("dialog", { name: title });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: confirmLabel }).click();
  await expect(dialog).toBeHidden();
}
