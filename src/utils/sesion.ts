import type { Tokens } from "@/services/api";
import * as SecureStore from "expo-secure-store";

const ACCESS_KEY = "planz_access_token";
const REFRESH_KEY = "planz_refresh_token";

// guarda los dos tokens JWT
export async function guardarSesion(tokens: Tokens): Promise<void> {
  await SecureStore.setItemAsync(ACCESS_KEY, tokens.access);
  await SecureStore.setItemAsync(REFRESH_KEY, tokens.refresh);
}

// obtiene el access token
export async function obtenerAccessToken(): Promise<string | null> {
  return SecureStore.getItemAsync(ACCESS_KEY);
}

// obtiene el refresh token
export async function obtenerRefreshToken(): Promise<string | null> {
  return SecureStore.getItemAsync(REFRESH_KEY);
}

// elimina ambos tokens al cerrar sesion
export async function eliminarSesion(): Promise<void> {
  await SecureStore.deleteItemAsync(ACCESS_KEY);
  await SecureStore.deleteItemAsync(REFRESH_KEY);
}
