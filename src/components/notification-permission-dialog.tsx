import { useAppTheme } from "@/contexts/app-theme";
import { reminderPermissionStatus } from "@/services/reminders";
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

// una solicitud inicial seguida de dos reintentos iniciados por el usuario
const MAX_REQUESTS = 3;

export default function NotificationPermissionDialog({
  onClose,
  onGranted,
}: {
  onClose: () => void;
  onGranted: () => void;
}) {
  const { colors } = useAppTheme();
  const [requests, setRequests] = useState(0);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const inFlight = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  async function requestPermission() {
    if (inFlight.current || requests >= MAX_REQUESTS) return;
    inFlight.current = true;
    setBusy(true);
    setRequests((value) => value + 1);
    try {
      const { allowed, canAskAgain } = await reminderPermissionStatus(true);
      if (!alive.current) return;
      if (allowed) {
        onGranted();
        return;
      }
      setFeedback(
        canAskAgain
          ? "No se activaron las notificaciones. Puedes reintentar o habilitarlas en la configuración."
          : "El teléfono no permite mostrar otra solicitud de permiso. Activa las notificaciones desde la configuración.",
      );
    } catch {
      if (alive.current)
        setFeedback(
          "No se pudo solicitar el permiso. Reintenta o abre la configuración de notificaciones.",
        );
    } finally {
      inFlight.current = false;
      if (alive.current) setBusy(false);
    }
  }

  async function openSettings() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await Linking.openSettings();
      // Los ajustes de Android/iOS pueden devolver el control antes de que la app vuelva a estar activa.
      // El observador de AppState también comprueba el permiso cuando el usuario regresa.
      const { allowed } = await reminderPermissionStatus();
      if (alive.current && allowed) onGranted();
    } catch {
      if (alive.current)
        setFeedback(
          "No se pudo abrir la configuración. Busca los permisos de la app en los ajustes del teléfono.",
        );
    } finally {
      inFlight.current = false;
      if (alive.current) setBusy(false);
    }
  }

  useEffect(() => {
    // Mantener el diálogo sincronizado tras habilitar el permiso en los ajustes del sistema.
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      void reminderPermissionStatus()
        .then(({ allowed }) => {
          if (alive.current && allowed) onGranted();
        })
        .catch(() => undefined);
    });
    return () => subscription.remove();
  }, [onGranted]);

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
              name="notifications-outline"
              size={36}
              color={colors.forest}
            />
            <Text
              accessibilityRole="header"
              style={[styles.title, { color: colors.text }]}
            >
              Activa las notificaciones
            </Text>
            <Text style={[styles.text, { color: colors.text }]}>
              Activa las notificaciones para recibir el aviso de tus
              actividades.
            </Text>
            {!!feedback && (
              <Text
                accessibilityLiveRegion="polite"
                style={[styles.text, { color: colors.secondaryText }]}
              >
                {feedback}
              </Text>
            )}
            {requests < MAX_REQUESTS ? (
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => {
                  void requestPermission();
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
                    {requests === 0
                      ? "Permitir notificaciones"
                      : `Reintentar (${requests} de 2)`}
                  </Text>
                )}
              </Pressable>
            ) : (
              <Text
                accessibilityLiveRegion="polite"
                style={[styles.text, { color: colors.secondaryText }]}
              >
                Ya usaste los dos reintentos. Puedes activarlas desde la
                configuración.
              </Text>
            )}
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => {
                if (!busy) onClose();
              }}
              style={styles.button}
            >
              <Text style={{ color: colors.secondaryText }}>Ahora no</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => {
                void openSettings();
              }}
              style={[
                styles.button,
                { borderWidth: 1, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.settingsText, { color: colors.forest }]}>
                Configuración de notificaciones
              </Text>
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
  settingsText: { fontSize: 16, fontWeight: "600", textAlign: "center" },
});
