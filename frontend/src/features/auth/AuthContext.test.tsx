import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/api/client";
import { AuthProvider } from "@/features/auth/AuthContext";
import { useAuth } from "@/features/auth/useAuth";

vi.mock("@/api/client", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  ApiError: class ApiError extends Error {},
}));

// Sesión ya abierta (ver nota en AppLayout.test.tsx sobre el mock de tokenStorage).
vi.mock("@/lib/tokenStorage", () => ({
  tokenStorage: {
    getAccess: () => "token-anterior",
    getRefresh: () => "refresh-anterior",
    set: vi.fn(),
    setAccess: vi.fn(),
    clear: vi.fn(),
  },
}));

let current = "estudio";
const SESSIONS = {
  estudio: {
    organization: { id: "o1", name: "Estudio Jurídico XYZ", timezone: "America/Guayaquil", default_currency: "USD", modules: [{ module_code: "legal", is_active: true }] },
    profile: { id: "u1", email: "admin@estudioxyz.demo", full_name: "Admin EstudioXYZ", permissions: ["legal:read"] },
  },
  motors: {
    organization: { id: "o2", name: "Motors Ecuador", timezone: "America/Guayaquil", default_currency: "USD", modules: [{ module_code: "moto", is_active: true }] },
    profile: { id: "u2", email: "admin@motorsecuador.demo", full_name: "Admin Motors", permissions: ["moto:read"] },
  },
} as const;

function Probe() {
  const { organization, profile, activeModules, can, login } = useAuth();
  return (
    <div>
      <p>org: {organization?.name ?? "—"}</p>
      <p>usuario: {profile?.full_name ?? "—"}</p>
      <p>módulos: {activeModules.join(",")}</p>
      <p>puede legal: {String(can("legal:read"))}</p>
      <button type="button" onClick={() => void login("admin@motorsecuador.demo", "x")}>
        entrar
      </button>
    </div>
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  current = "estudio";
  vi.mocked(apiClient.get).mockImplementation((url: string) => {
    const session = SESSIONS[current as keyof typeof SESSIONS];
    if (url === "/organizations/me/") return Promise.resolve({ data: session.organization });
    if (url === "/users/me/") return Promise.resolve({ data: session.profile });
    return Promise.reject(new Error(url));
  });
});

describe("AuthProvider", () => {
  it("al iniciar sesión con otra cuenta sobre una sesión abierta, recarga empresa, módulos y permisos", async () => {
    vi.mocked(apiClient.post).mockImplementation(() => {
      current = "motors";
      return Promise.resolve({ data: { access: "token-nuevo", refresh: "refresh-nuevo" } });
    });
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>
    );
    expect(await screen.findByText("org: Estudio Jurídico XYZ")).toBeInTheDocument();

    await act(async () => screen.getByRole("button", { name: "entrar" }).click());

    await waitFor(() => expect(screen.getByText("org: Motors Ecuador")).toBeInTheDocument());
    expect(screen.getByText("usuario: Admin Motors")).toBeInTheDocument();
    expect(screen.getByText("módulos: moto")).toBeInTheDocument();
    expect(screen.getByText("puede legal: false")).toBeInTheDocument();
  });
});
