import {
  ApiError,
  BASE_URL,
  obtenerPerfil,
  sessionClient,
  type Tokens,
  type Usuario,
} from "@/services/api";
import { guardarPerfilLocal, obtenerAccessToken, obtenerPerfilLocal, obtenerServidorSesion } from "@/utils/sesion";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { useOnline } from "./online";

type SesionContextValue = {
  sesion: string | null;
  usuario: Usuario | null;
  cargando: boolean;
  error: string | null;
  reintentarSesion: () => void;
  volverAlLogin: () => Promise<void>;
  iniciarSesion: (tokens: Tokens) => Promise<void>;
  cerrarSesion: () => Promise<void>;
};

const SesionContext = createContext<SesionContextValue | null>(null);

export function SesionProvider({ children }: PropsWithChildren) {
  const { available, revision } = useOnline();
  const [sesion, setSesion] = useState<string | null>(null);
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);
  const generation = useRef(0);

  useEffect(
    () =>
      sessionClient.subscribe((tokens) => {
        setSesion(tokens?.access ?? null);
        if (!tokens) { ++generation.current; setUsuario(null); }
      }),
    [],
  );

  useEffect(() => {
    let activo = true;
    const current = generation.current;
    const isCurrent = () => activo && current === generation.current;

    async function restaurarSesion() {
      try {
        const token = await obtenerAccessToken();
        const savedBackend = await obtenerServidorSesion();
        if (!isCurrent()) return;
        if (token && savedBackend && savedBackend !== BASE_URL) {
          await sessionClient.clear();
          return;
        }
        const cached = token && BASE_URL ? await obtenerPerfilLocal(BASE_URL) : null;
        if (!isCurrent()) return;
        if (cached) {
          setUsuario(cached); setSesion(token); setCargando(false); setError(null);
        }
        if (!available) {
          if (!cached && token) setError("Conéctate una vez para recuperar el perfil de esta cuenta.");
          return;
        }
        const perfil = token ? await obtenerPerfil() : null;
        const currentToken = perfil ? await obtenerAccessToken() : null;
        if (isCurrent()) {
          if (perfil && BASE_URL) await guardarPerfilLocal(BASE_URL, perfil);
          if (!isCurrent()) return;
          setError(null);
          setUsuario(perfil);
          setSesion(currentToken);
        }
      } catch (err) {
        if (!isCurrent()) return;

        if (err instanceof ApiError && err.status === 401) {
          try {
            await sessionClient.clear();
            if (activo) {
              setUsuario(null);
              setSesion(null);
            }
          } catch {
            if (activo)
              setError("No se pudo limpiar la sesión. Intenta de nuevo.");
          }
        } else {
          // Un fallo de red o del servidor no equivale a una sesión inválida.
          const cached = BASE_URL ? await obtenerPerfilLocal(BASE_URL) : null;
          if (!isCurrent()) return;
          if (!cached) setError(
            err instanceof ApiError
              ? `El servicio de sesión no está disponible (HTTP ${err.status}). Intenta de nuevo.`
              : "No se pudo verificar tu sesión. El servidor no está disponible o no se pudo leer la sesión guardada. Intenta de nuevo.",
          );
        }
      } finally {
        if (activo) setCargando(false);
      }
    }

    void restaurarSesion();
    return () => {
      activo = false;
    };
  }, [intento, available, revision]);

  const reintentarSesion = useCallback(() => {
    setError(null);
    setCargando(true);
    setIntento((actual) => actual + 1);
  }, []);

  const volverAlLogin = useCallback(async () => {
    try {
      await sessionClient.clear();
      setUsuario(null);
      setSesion(null);
      setError(null);
    } catch {
      setError(
        "No se pudo limpiar la sesión guardada puedes intentar de nuevo",
      );
    }
  }, []);

  const iniciarSesion = useCallback(async (tokens: Tokens) => {
    // Identifica la cuenta mediante el perfil autenticado del servidor
    const perfil = await obtenerPerfil(tokens.access);
    ++generation.current;
    await sessionClient.clear();
    await sessionClient.start(tokens);
    if (BASE_URL) await guardarPerfilLocal(BASE_URL, perfil);
    setUsuario(perfil);
    setSesion(tokens.access);
  }, []);

  const cerrarSesion = useCallback(async () => {
    ++generation.current;
    await sessionClient.logout();
    setUsuario(null);
    setSesion(null);
  }, []);

  const value = useMemo(
    () => ({
      sesion,
      usuario,
      cargando,
      error,
      reintentarSesion,
      volverAlLogin,
      iniciarSesion,
      cerrarSesion,
    }),
    [
      sesion,
      usuario,
      cargando,
      error,
      reintentarSesion,
      volverAlLogin,
      iniciarSesion,
      cerrarSesion,
    ],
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
