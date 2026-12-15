import type { Tokens } from "@/services/session-client";
import type { Usuario } from "@/services/api";
import * as SecureStore from "expo-secure-store";
const SESSION_KEY = "planz_session_v2";
const ACCESS_KEY = "planz_access_token";
const REFRESH_KEY = "planz_refresh_token";
let queue: Promise<unknown> = Promise.resolve();
function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task);
  queue = result.catch(() => undefined);
  return result;
}
// Un único valor serializado evita mezclar tokens de acceso y renovación de distintas renovaciones.
export function guardarSesion(tokens: Tokens): Promise<void> {
  return enqueue(async () => {
    const previous = await SecureStore.getItemAsync(SESSION_KEY);
    const identity = previous ? (JSON.parse(previous) as { identity?: unknown }).identity : undefined;
    await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify({ ...tokens, identity }));
  });
}
export function guardarPerfilLocal(backend: string, usuario: Usuario): Promise<void> {
  return enqueue(async () => {
    const raw = await SecureStore.getItemAsync(SESSION_KEY);
    if (!raw) return;
    await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify({ ...JSON.parse(raw), identity: { backend, usuario } }));
  });
}
export function obtenerPerfilLocal(backend: string): Promise<Usuario | null> {
  return enqueue(async () => {
    const raw = await SecureStore.getItemAsync(SESSION_KEY);
    const identity = raw ? (JSON.parse(raw) as { identity?: { backend: string; usuario: Usuario } }).identity : null;
    return identity?.backend === backend && typeof identity.usuario?.id === "number" ? identity.usuario : null;
  });
}
export function obtenerServidorSesion(): Promise<string | null> {
  return enqueue(async () => {
    const raw = await SecureStore.getItemAsync(SESSION_KEY);
    return raw ? (JSON.parse(raw) as { identity?: { backend: string } }).identity?.backend ?? null : null;
  });
}
export function obtenerTokens(): Promise<Tokens | null> {
  return enqueue(async () => {
    const raw = await SecureStore.getItemAsync(SESSION_KEY);
    if (raw) {
      const value = JSON.parse(raw) as Tokens;
      if (typeof value?.access !== "string" || !value.access || typeof value.refresh !== "string" || !value.refresh) {
        throw new Error("La sesión guardada no es válida.");
      }
      return value;
    }
    const access = await SecureStore.getItemAsync(ACCESS_KEY);
    const refresh = await SecureStore.getItemAsync(REFRESH_KEY);
    if (!access || !refresh) return null;
    const tokens = { access, refresh };
    await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(tokens));
    await SecureStore.deleteItemAsync(ACCESS_KEY);
    await SecureStore.deleteItemAsync(REFRESH_KEY);
    return tokens;
  });
}
export async function obtenerAccessToken() { return (await obtenerTokens())?.access ?? null; }
export async function obtenerRefreshToken() { return (await obtenerTokens())?.refresh ?? null; }
export function eliminarSesion(): Promise<void> {
  return enqueue(async () => {
    await SecureStore.deleteItemAsync(SESSION_KEY);
    await SecureStore.deleteItemAsync(ACCESS_KEY);
    await SecureStore.deleteItemAsync(REFRESH_KEY);
  });
}
