import { eliminarSesion, guardarSesion, obtenerTokens } from "@/utils/sesion";
import { reportConnection } from "./connection-state";
import { SessionClient, type Tokens } from "./session-client";
export type { Tokens } from "./session-client";
export const BASE_URL = process.env.EXPO_PUBLIC_API_URL;

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export type Usuario = {
  id: number;
  username: string;
  email: string;
};

export type RegistroDatos = {
  username: string;
  email: string;
  password: string;
};

export type LoginDatos = {
  email: string;
  password: string;
};

// Funcion para enviar solicitudes a Django
async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {},
  formatError?: (data: unknown, status: number) => string,
  timeoutMs = 15_000,
): Promise<T> {
  if (!BASE_URL) {
    throw new Error("No está configurada EXPO_PUBLIC_API_URL");
  }

  const url = new URL(BASE_URL);
  const development = typeof __DEV__ !== "undefined" && __DEV__;
  if (url.protocol !== "https:" && !(development && url.protocol === "http:")) {
    throw new Error(
      "La API debe usar HTTPS. HTTP solo se permite en desarrollo.",
    );
  }

  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");
  if (!(options.body instanceof FormData))
    headers.set("Content-Type", "application/json");
  const controller = new AbortController();
  const abort = () => controller.abort();
  options.signal?.addEventListener("abort", abort, { once: true });
  if (options.signal?.aborted) controller.abort();
  const timeout = setTimeout(abort, timeoutMs);
  try {
    const response = await fetch(`${BASE_URL}${endpoint}`, {
      ...options,
      headers,
      signal: controller.signal,
      cache: "no-store",
    });

    reportConnection(response.status < 500);
    const data: unknown = await response.json().catch(() => null);

    if (!response.ok) {
      if (formatError) {
        throw new ApiError(formatError(data, response.status), response.status);
      }

      let mensaje = `Error HTTP ${response.status}`;

      if (data && typeof data === "object") {
        const errores = Object.entries(data).map(([campo, valor]) => {
          const detalle = Array.isArray(valor)
            ? valor.join(", ")
            : String(valor);

          return `${campo}: ${detalle}`;
        });

        if (errores.length > 0) {
          mensaje = errores.join("\n");
        }
      }

      throw new ApiError(mensaje, response.status);
    }

    return data as T;
  } catch (error) {
    if (!(error instanceof ApiError) && !options.signal?.aborted)
      reportConnection(false);
    throw error;
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener("abort", abort);
  }
}

export async function comprobarServidor() {
  const response = await apiRequest<{ status: string }>(
    "/api/health/",
    {},
    undefined,
    5000,
  );
  if (response?.status !== "ok")
    throw new Error("El servidor no respondió correctamente.");
}

export const sessionClient = new SessionClient(
  { read: obtenerTokens, write: guardarSesion, clear: eliminarSesion },
  apiRequest,
  (error) => error instanceof ApiError && error.status === 401,
);
export const authenticatedRequest = <T>(
  endpoint: string,
  options?: RequestInit,
) => sessionClient.authorized<T>(endpoint, options);

function mensajeErrorRegistro(data: unknown): string {
  const mensajes: string[] = [];

  if (data && typeof data === "object") {
    if ("username" in data) {
      mensajes.push("Revisa el nombre de usuario e inténtalo de nuevo.");
    }
    if ("password" in data) {
      mensajes.push(
        "La contraseña no cumple los requisitos de seguridad. Prueba con una más larga y difícil de adivinar.",
      );
    }
    if ("email" in data) {
      mensajes.push(
        /registrado|already|unique/i.test(String(data.email))
          ? "Ese correo electrónico ya está registrado."
          : "Revisa el correo electrónico e inténtalo de nuevo.",
      );
    }
  }

  return (
    mensajes.join("\n") || "No se pudo crear la cuenta. Inténtalo de nuevo."
  );
}

// Registrar usuario
export async function registrarUsuario(datos: RegistroDatos): Promise<Usuario> {
  return apiRequest<Usuario>(
    "/api/register/",
    {
      method: "POST",
      body: JSON.stringify({
        ...datos,
        email: datos.email.trim().toLowerCase(),
      }),
    },
    mensajeErrorRegistro,
  );
}

// Iniciar sesión
export async function iniciarSesion(datos: LoginDatos): Promise<Tokens> {
  return apiRequest<Tokens>(
    "/api/login/",
    {
      method: "POST",
      body: JSON.stringify({
        ...datos,
        email: datos.email.trim().toLowerCase(),
      }),
    },
    (_data, status) => {
      if (status === 401) return "Correo o contraseña incorrectos.";
      if (status === 429)
        return "Demasiados intentos, espera un momento e inténtalo de nuevo.";
      return "No se pudo iniciar sesión, puedes intentarlo de nuevo.";
    },
  );
}

// Obtener perfil autenticado
export async function obtenerPerfil(accessToken?: string): Promise<Usuario> {
  if (!accessToken) return authenticatedRequest<Usuario>("/api/profile/");
  return apiRequest<Usuario>("/api/profile/", {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
}
