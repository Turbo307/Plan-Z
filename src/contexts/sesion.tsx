import { ApiError, obtenerPerfil, type Tokens, type Usuario } from "@/services/api";
import {
  eliminarSesion,
  guardarSesion,
  obtenerAccessToken,
} from "@/utils/sesion";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";

type SesionContextValue = {
  sesion: string | null;
  usuario: Usuario | null;
  cargando: boolean;
  error: string | null;
  reintentarSesion: () => void;
  iniciarSesion: (tokens: Tokens) => Promise<void>;
  cerrarSesion: () => Promise<void>;
};

const SesionContext = createContext<SesionContextValue | null>(null);

export function SesionProvider({ children }: PropsWithChildren) {
  const [sesion, setSesion] = useState<string | null>(null);
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let activo = true;

    async function restaurarSesion() {
      try {
        const token = await obtenerAccessToken();
        // Un token guardado puede haber caducado o haber sido revocado.
        const perfil = token ? await obtenerPerfil(token) : null;
        if (activo) {
          setUsuario(perfil);
          setSesion(token);
        }
      } catch (err) {
        if (!activo) return;

        if (err instanceof ApiError && err.status === 401) {
          try {
            await eliminarSesion();
            if (activo) {
              setUsuario(null);
              setSesion(null);
            }
          } catch {
            if (activo) setError("No se pudo limpiar la sesión. Intenta de nuevo.");
          }
        } else {
          // Un fallo de red o del servidor no equivale a una sesión inválida.
          setError("No se pudo verificar tu sesión. Revisa tu conexión e intenta de nuevo.");
        }
      } finally {
        if (activo) setCargando(false);
      }
    }

    void restaurarSesion();
    return () => {
      activo = false;
    };
  }, [intento]);

  const reintentarSesion = useCallback(() => {
    setError(null);
    setCargando(true);
    setIntento((actual) => actual + 1);
  }, []);

  const iniciarSesion = useCallback(async (tokens: Tokens) => {
    // Use the authenticated profile, never a typed username, to own local data.
    const perfil = await obtenerPerfil(tokens.access);
    await guardarSesion(tokens);
    setUsuario(perfil);
    setSesion(tokens.access);
  }, []);

  const cerrarSesion = useCallback(async () => {
    await eliminarSesion();
    setUsuario(null);
    setSesion(null);
  }, []);

  const value = useMemo(
    () => ({ sesion, usuario, cargando, error, reintentarSesion, iniciarSesion, cerrarSesion }),
    [sesion, usuario, cargando, error, reintentarSesion, iniciarSesion, cerrarSesion],
  );

  return (
    <SesionContext.Provider value={value}>{children}</SesionContext.Provider>
  );
}

export function useSesion() {
  const context = useContext(SesionContext);
  if (!context) throw new Error("useSesion requiere SesionProvider");
  return context;
}
