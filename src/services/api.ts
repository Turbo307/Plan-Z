export const BASE_URL = process.env.EXPO_PUBLIC_API_URL;

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "ApiError";
  }
}

export type Usuario = {
  id: number;
  username: string;
  email: string;
};

export type Tokens = {
  access: string;
  refresh: string;
};
export type RegistroDatos = {
  username: string;
  email: string;
  password: string;
};

export type LoginDatos = {
  username: string;
  password: string;
};

// Funcion para enviar solicitudes a Django
async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {},
  formatError?: (data: unknown, status: number) => string,
): Promise<T> {
  if (!BASE_URL) {
    throw new Error("No está configurada EXPO_PUBLIC_API_URL");
  }

  const response = await fetch(`${BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    if (formatError) {
      throw new ApiError(formatError(data, response.status), response.status);
    }

    let mensaje = `Error HTTP ${response.status}`;

    if (data && typeof data === "object") {
      const errores = Object.entries(data).map(([campo, valor]) => {
        const detalle = Array.isArray(valor) ? valor.join(", ") : String(valor);

        return `${campo}: ${detalle}`;
      });

      if (errores.length > 0) {
        mensaje = errores.join("\n");
      }
    }

    throw new ApiError(mensaje, response.status);
  }

  return data as T;
}

function mensajeErrorRegistro(data: unknown): string {
  const mensajes: string[] = [];

  if (data && typeof data === "object") {
    if ("username" in data) {
      const detalle = String(data.username);
      mensajes.push(
        /already (?:exists|taken|in use|registered)|unique|ya (?:existe|está en uso|está registrado)/i.test(detalle)
          ? "Ese nombre de usuario ya está en uso."
          : "Revisa el nombre de usuario e inténtalo de nuevo.",
      );
    }
    if ("password" in data) {
      mensajes.push("La contraseña no cumple los requisitos de seguridad. Prueba con una más larga y difícil de adivinar.");
    }
    if ("email" in data) {
      mensajes.push("Revisa el correo electrónico e inténtalo de nuevo.");
    }
  }

  return mensajes.join("\n") || "No se pudo crear la cuenta. Inténtalo de nuevo.";
}

// Registrar usuario
export async function registrarUsuario(datos: RegistroDatos): Promise<Usuario> {
  return apiRequest<Usuario>(
    "/api/register/",
    { method: "POST", body: JSON.stringify(datos) },
    mensajeErrorRegistro,
  );
}

// Iniciar sesión
export async function iniciarSesion(datos: LoginDatos): Promise<Tokens> {
  return apiRequest<Tokens>(
    "/api/login/",
    { method: "POST", body: JSON.stringify(datos) },
    (_data, status) => {
      if (status === 401) return "Usuario o contraseña incorrectos.";
      if (status === 429) return "Demasiados intentos. Espera un momento e inténtalo de nuevo.";
      return "No se pudo iniciar sesión. Inténtalo de nuevo.";
    },
  );
}

// Obtener perfil autenticado
export async function obtenerPerfil(accessToken: string): Promise<Usuario> {
  return apiRequest<Usuario>("/api/profile/", {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
}
