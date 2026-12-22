import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { expect, request, test as setup } from "@playwright/test";

import { API_URL, AUTH_DIR, DATA_FILE, randomDocument, storageStateFor, USERS, type E2EData, type Role } from "./support";

const APP_ORIGIN = "http://localhost:5173";
const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");

interface Tokens {
  access: string;
  refresh: string;
}

/**
 * Emite los JWT dentro del contenedor del backend en vez de llamar al login: el login admite
 * 10 intentos por minuto y 100 al día, y una corrida necesita una sesión por rol. El login real
 * se prueba aparte, desde su pantalla, en `core/login.spec.ts`.
 */
function mintTokens(emails: string[]): Record<string, Tokens> {
  const code = [
    "import json",
    "from rest_framework_simplejwt.tokens import RefreshToken",
    "from apps.users.models import User",
    "out = {}",
    `for email in ${JSON.stringify(emails)}:`,
    "    token = RefreshToken.for_user(User.objects.get(email=email))",
    "    out[email] = {'access': str(token.access_token), 'refresh': str(token)}",
    "print('E2E_TOKENS=' + json.dumps(out))",
  ].join("\n");
  const output = execFileSync("docker", ["compose", "exec", "-T", "backend", "python", "manage.py", "shell", "-c", code], {
    cwd: REPO_ROOT,
    encoding: "utf-8",
  });
  const line = output.split(/\r?\n/).find((l) => l.startsWith("E2E_TOKENS="));
  if (!line) throw new Error(`No se pudieron emitir los tokens. ¿Corriste seed_demo?\n${output}`);
  return JSON.parse(line.slice("E2E_TOKENS=".length)) as Record<string, Tokens>;
}

/** Sesión guardada como la deja la app (localStorage). */
function writeStorageState(role: Role, tokens: Tokens) {
  const state = {
    cookies: [],
    origins: [
      {
        origin: APP_ORIGIN,
        localStorage: [
          { name: "oc_access_token", value: tokens.access },
          { name: "oc_refresh_token", value: tokens.refresh },
        ],
      },
    ],
  };
  fs.writeFileSync(storageStateFor(role), JSON.stringify(state));
}

function randomLetters(length: number): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz";
  return Array.from({ length }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
}

function yearsAgo(years: number): string {
  const date = new Date();
  date.setFullYear(date.getFullYear() - years);
  return date.toISOString().slice(0, 10);
}

setup("prepara sesiones por rol y datos únicos de esta corrida", async () => {
  const api = await request.newContext();
  // Cualquier respuesta HTTP (aunque sea 404) confirma que el servidor está arriba.
  const health = await api.get(`${API_URL}/`).catch(() => null);
  expect(health, `El backend no responde en ${API_URL}: levanta docker compose primero`).not.toBeNull();

  fs.mkdirSync(AUTH_DIR, { recursive: true });
  const roles = Object.keys(USERS) as Role[];
  const minted = mintTokens(roles.map((role) => USERS[role]));
  for (const role of roles) writeStorageState(role, minted[USERS[role]]);

  const runId = randomLetters(5);
  const asReception = { Authorization: `Bearer ${minted[USERS.reception].access}` };
  async function createCustomer(firstName: string, birthDate: string) {
    const document = randomDocument();
    const lastName = `Prueba ${runId}`;
    const response = await api.post(`${API_URL}/customers/`, {
      headers: asReception,
      data: { first_name: firstName, last_name: lastName, document_number: document, birth_date: birthDate },
    });
    expect(response.status(), await response.text()).toBe(201);
    const body = (await response.json()) as { id: string };
    return { id: body.id, name: `${firstName} ${lastName}`, document };
  }

  const adult = await createCustomer("Adulta", yearsAgo(35));
  const minor = await createCustomer("Menor", yearsAgo(10));
  const forDuplicate = await createCustomer("Duplicado", yearsAgo(40));
  const withRecordCustomer = await createCustomer("Expediente", yearsAgo(28));

  const opened = await api.post(`${API_URL}/modules/dental/records/`, {
    headers: { Authorization: `Bearer ${minted[USERS.dentist].access}` },
    data: { customer: withRecordCustomer.id, profile: { allergies: "Látex", current_medication: "Ninguna" } },
  });
  expect(opened.status(), await opened.text()).toBe(201);
  const record = (await opened.json()) as { id: string; clinical_record_number: string };

  const data: E2EData = {
    runId,
    adult,
    minor,
    forDuplicate,
    withRecord: { ...withRecordCustomer, recordId: record.id, clinicalRecordNumber: record.clinical_record_number },
  };
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
  await api.dispose();
});
