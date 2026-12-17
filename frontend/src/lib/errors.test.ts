import { AxiosError } from "axios";
import { describe, expect, it } from "vitest";

import { ApiError } from "@/api/client";
import { describeLoadError, errorCode, errorMessage, isConflict, isForbidden, isNetworkError, supportCode } from "@/lib/errors";

const body = { code: "conflict", message: "Ese horario ya no está disponible.", details: {}, request_id: "r1" };

describe("errorMessage", () => {
  it("usa el mensaje del backend cuando es un ApiError", () => {
    expect(errorMessage(new ApiError(body, 409), "genérico")).toBe("Ese horario ya no está disponible.");
  });

  it("usa el genérico ante errores desconocidos, sin filtrar texto técnico", () => {
    expect(errorMessage(new Error("ECONNRESET stack..."), "No se pudo completar la acción.")).toBe("No se pudo completar la acción.");
    expect(errorMessage("algo", "x")).toBe("x");
  });
});

describe("isForbidden / isConflict", () => {
  it("reconoce 403 y 409 en ApiError", () => {
    expect(isForbidden(new ApiError(body, 403))).toBe(true);
    expect(isForbidden(new ApiError(body, 500))).toBe(false);
    expect(isConflict(new ApiError(body, 409))).toBe(true);
  });

  it("reconoce 403 en errores crudos de axios", () => {
    const error = new AxiosError("forbidden", "ERR_BAD_REQUEST", undefined, undefined, {
      status: 403,
      statusText: "Forbidden",
      headers: {},
      config: {} as never,
      data: {},
    });
    expect(isForbidden(error)).toBe(true);
  });

  it("un error de red no es un 403", () => {
    expect(isForbidden(new Error("Network Error"))).toBe(false);
  });
});

const axiosWithoutResponse = () => new AxiosError("Network Error", "ERR_NETWORK");
const axiosWithStatus = (status: number) =>
  new AxiosError("bad", "ERR_BAD_RESPONSE", undefined, undefined, {
    status,
    statusText: "x",
    headers: {},
    config: {} as never,
    data: "<html>502 Bad Gateway</html>",
  });
const internal = new ApiError(
  { code: "internal_error", message: "Ocurrió un error inesperado. Contacte a soporte con el request_id.", details: {}, request_id: "0804f8ac-7ce6-4682-90df-92ea51a63305" },
  500
);

describe("errores de conexión y del servidor", () => {
  it("sin respuesta del servidor es un error de red con mensaje claro", () => {
    expect(isNetworkError(axiosWithoutResponse())).toBe(true);
    expect(isNetworkError(axiosWithStatus(502))).toBe(false);
    expect(errorMessage(axiosWithoutResponse(), "x")).toBe(
      "No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo."
    );
  });

  it("un 5xx sin formato uniforme (proxy caído) avisa que el servicio no está disponible", () => {
    expect(errorMessage(axiosWithStatus(502), "x")).toBe(
      "El servicio no está disponible en este momento. Inténtalo de nuevo en unos minutos."
    );
  });

  it("un error inesperado muestra un código de soporte corto en vez de pedir el request_id", () => {
    expect(supportCode(internal)).toBe("0804F8AC");
    expect(errorMessage(internal, "x")).toBe(
      "Ocurrió un error inesperado. Si se repite, comparte este código con soporte: 0804F8AC."
    );
  });

  it("errorCode expone el código estable del backend", () => {
    expect(errorCode(new ApiError(body, 409))).toBe("conflict");
    expect(errorCode(axiosWithoutResponse())).toBe("network_error");
    expect(errorCode(new Error("x"))).toBeUndefined();
  });
});

describe("describeLoadError", () => {
  it("explica la causa real según el tipo de fallo", () => {
    expect(describeLoadError(new ApiError(body, 403))).toBe("No tienes permiso para ver esta información.");
    expect(describeLoadError(axiosWithoutResponse())).toMatch(/No hay conexión/);
    expect(describeLoadError(internal)).toMatch(/0804F8AC/);
    expect(describeLoadError(new Error("x"))).toBe("Comprueba tu conexión e inténtalo de nuevo.");
  });
});
