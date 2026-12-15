import { Pressable, Text, View } from "react-native";
import { useOnline } from "@/contexts/online";
import { useSync } from "@/contexts/sync";
import { useSesion } from "@/contexts/sesion";
import { useAppTheme } from "@/contexts/app-theme";

export default function SyncNotice() {
  const { available } = useOnline();
  const { pending, syncing, error, retry } = useSync();
  const { usuario } = useSesion();
  const { colors } = useAppTheme();
  if (!usuario || (available && !pending && !error)) return null;
  const message = error ?? (syncing ? `Enviando ${pending} cambios…` : !available
    ? `Sin conexión · Guardado en este dispositivo${pending ? ` · ${pending} pendientes` : ""}`
    : `${pending} cambios guardados aquí, pendientes de enviar`);
  return <View style={{ backgroundColor: colors.surface, paddingHorizontal: 16, paddingVertical: 8, flexDirection: "row", alignItems: "center", gap: 8 }}>
    <Text accessibilityLiveRegion="polite" style={{ color: colors.text, flex: 1, fontSize: 12 }}>{message}</Text>
    {available && !syncing && <Pressable accessibilityRole="button" onPress={retry} style={{ padding: 10, minHeight: 44, justifyContent: "center" }}>
      <Text style={{ color: colors.forest }}>Reintentar</Text>
    </Pressable>}
  </View>;
}
