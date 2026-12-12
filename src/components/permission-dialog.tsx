import { useAppTheme } from "@/contexts/app-theme";
import {
  notificationPermissionDenials,
  saveNotificationPermissionDenials,
} from "@/services/notification-permission-preferences";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

export type PermissionStatus = { allowed: boolean; canAskAgain: boolean };
type Kind = "microphone" | "notifications";
// Los rechazos se conservan al cerrar el aviso durante esta ejecución de la app.
const denials: Record<Kind, number> = { microphone: 0, notifications: 0 };

export default function PermissionDialog({
  kind,
  status,
  onClose,
  onGranted,
}: {
  kind: Kind;
  status: (request?: boolean) => Promise<PermissionStatus>;
  onClose: () => void;
  onGranted: () => void;
}) {
  const { colors, darkMode } = useAppTheme();
  const accent = darkMode ? colors.grass : colors.forest;
  const [needsSettings, setNeedsSettings] = useState(denials[kind] >= 2);
  const [busy, setBusy] = useState(true);
  const [feedback, setFeedback] = useState("");
  const alive = useRef(true);
  const inFlight = useRef(false);
  const granted = useRef(onGranted);
  granted.current = onGranted;
  const microphone = kind === "microphone";

  useEffect(() => {
    alive.current = true;
    let revision = 0;
    const check = async () => {
      const current = ++revision;
      try {
        if (kind === "notifications")
          denials[kind] = await notificationPermissionDenials();
        const result = await status();
        if (!alive.current || current !== revision) return;
        if (result.allowed) {
          denials[kind] = 0;
          granted.current();
        } else setNeedsSettings(denials[kind] >= 2 || !result.canAskAgain);
      } catch {
        if (alive.current)
          setFeedback("No se pudo comprobar el permiso, intenta de nuevo.");
      } finally {
        if (alive.current && !inFlight.current) setBusy(false);
      }
    };
    void check();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active" && !inFlight.current) void check();
    });
    return () => {
      alive.current = false;
      ++revision;
      subscription.remove();
    };
  }, [kind, status]);

  async function act() {
    if (inFlight.current || busy) return;
    inFlight.current = true;
    setBusy(true);
    setFeedback("");
    try {
      const current = await status();
      if (!alive.current) return;
      if (current.allowed) {
        denials[kind] = 0;
        granted.current();
        return;
      }
      if (denials[kind] >= 2 || !current.canAskAgain) {
        setNeedsSettings(true);
        await Linking.openSettings();
        const result = await status();
        if (alive.current && result.allowed) {
          denials[kind] = 0;
          granted.current();
        }
        return;
      }
      const result = await status(true);
      if (result.allowed) denials[kind] = 0;
      else denials[kind]++;
      if (kind === "notifications")
        await saveNotificationPermissionDenials(denials[kind]);
      if (!alive.current) return;
      if (result.allowed) granted.current();
      else {
        setNeedsSettings(denials[kind] >= 2 || !result.canAskAgain);
      }
    } catch {
      if (alive.current)
        setFeedback(
          "No se pudo completar la acción, intenta de nuevo o busca Plan Z en los ajustes del teléfono.",
        );
    } finally {
      inFlight.current = false;
      if (alive.current) setBusy(false);
    }
  }

  return (
    <Modal
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!busy) onClose();
      }}
    >
      <View style={styles.backdrop}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View
            accessibilityViewIsModal
            style={[styles.card, { backgroundColor: colors.surface }]}
          >
            <Ionicons
              name={microphone ? "mic-outline" : "notifications-outline"}
              size={36}
              color={accent}
            />
            <Text
              accessibilityRole="header"
              style={[styles.title, { color: colors.text }]}
            >
              {microphone
                ? "Permite el micrófono"
                : "Permite las notificaciones"}
            </Text>
            <Text style={[styles.text, { color: colors.text }]}>
              {microphone
                ? "Plan Z necesita el micrófono para completar actividades con tu voz, el audio no se guarda, también puedes llenar el formulario a mano."
                : "Plan Z necesita las notificaciones para avisarte cuando se acerquen tus actividades, puedes seguir guardándolas aunque no actives los avisos."}
            </Text>
            {needsSettings && (
              <Text style={[styles.text, { color: colors.secondaryText }]}>
                {microphone
                  ? "Para activar este permiso, abre la configuración de Plan Z en el teléfono."
                  : "No volveremos a pedirte este permiso automáticamente, puedes habilitar las notificaciones cuando quieras en Ajustes de Plan Z, o en el boton de abajo Ok"}
              </Text>
            )}
            {!!feedback && (
              <Text
                accessibilityLiveRegion="polite"
                style={[styles.text, { color: colors.secondaryText }]}
              >
                {feedback}
              </Text>
            )}
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => {
                void act();
              }}
              style={[
                styles.button,
                { backgroundColor: colors.forest, opacity: busy ? 0.6 : 1 },
              ]}
            >
              {busy ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text style={styles.primaryText}>
                  {needsSettings
                    ? "Ir a configuración"
                    : microphone
                      ? "Permitir micrófono"
                      : "Permitir notificaciones"}
                </Text>
              )}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={onClose}
              style={styles.button}
            >
              <Text style={{ color: colors.secondaryText }}>Por ahora no</Text>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)" },
  scroll: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  card: {
    width: "100%",
    maxWidth: 420,
    borderRadius: 24,
    padding: 24,
    gap: 16,
    alignItems: "center",
  },
  title: { fontSize: 23, fontWeight: "700", textAlign: "center" },
  text: { fontSize: 16, lineHeight: 23, textAlign: "center" },
  button: {
    width: "100%",
    minHeight: 48,
    padding: 14,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryText: {
    color: "white",
    fontSize: 16,
    fontWeight: "600",
    textAlign: "center",
  },
});
