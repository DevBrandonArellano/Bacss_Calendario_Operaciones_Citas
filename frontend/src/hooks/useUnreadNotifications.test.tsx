import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/api/client";
import { announceNotificationsChanged } from "@/features/notifications/api";
import { useUnreadNotifications } from "@/hooks/useUnreadNotifications";

vi.mock("@/api/client", () => ({
  apiClient: { get: vi.fn() },
  ApiError: class ApiError extends Error {},
}));

const wrapper = ({ children }: { children: ReactNode }) => <MemoryRouter>{children}</MemoryRouter>;

function unread(count: number) {
  return { data: { count, next: null, previous: null, results: [] } };
}

describe("useUnreadNotifications", () => {
  beforeEach(() => vi.resetAllMocks());

  it("recalcula el contador cuando se anuncia un cambio, sin cambiar de pantalla", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce(unread(3)).mockResolvedValueOnce(unread(2));
    const { result } = renderHook(() => useUnreadNotifications(), { wrapper });
    await waitFor(() => expect(result.current).toBe(3));

    act(() => announceNotificationsChanged());

    await waitFor(() => expect(result.current).toBe(2));
  });

  it("un error deja el contador como desconocido (null), no en cero", async () => {
    vi.mocked(apiClient.get).mockRejectedValueOnce(new Error("offline"));
    const { result } = renderHook(() => useUnreadNotifications(), { wrapper });

    await waitFor(() => expect(vi.mocked(apiClient.get)).toHaveBeenCalled());
    expect(result.current).toBeNull();
  });
});
