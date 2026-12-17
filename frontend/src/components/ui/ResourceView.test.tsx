import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ApiError } from "@/api/client";
import { ResourceView } from "@/components/ui/ResourceView";

describe("ResourceView", () => {
  it("un 403 explica la falta de permiso en vez de culpar a la conexión", () => {
    const error = new ApiError({ code: "permission_denied", message: "x", details: {}, request_id: "r" }, 403);
    render(
      <ResourceView state={{ status: "error", error }} errorTitle="No se pudieron cargar los clientes" onRetry={vi.fn()}>
        {() => null}
      </ResourceView>
    );

    expect(screen.getByRole("alert")).toHaveTextContent("No tienes permiso para ver esta información.");
    expect(screen.queryByText(/conexión/)).not.toBeInTheDocument();
  });
});
