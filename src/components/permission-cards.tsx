import { useAppTheme } from "@/contexts/app-theme";
import { useReminders } from "@/contexts/reminders";
import { exactAlarmsSupported, exactAlarmPermissionStatus, reminderPermissionStatus } from "@/services/reminders";
import { softTick } from "@/utils/haptics";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  Alert,
  AppState,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import MicrophonePermissionDialog, { microphonePermissionStatus } from "./microphone-permission-dialog";
import NotificationPermissionDialog from "./notification-permission-dialog";
import ExactAlarmPermissionDialog from "./exact-alarm-permission-dialog";

type Kind = "notifications" | "microphone" | "exactAlarms";
const statusFor = { notifications: reminderPermissionStatus, microphone: microphonePermissionStatus, exactAlarms: exactAlarmPermissionStatus };
export default function PermissionCards() {
  const { colors } = useAppTheme();
  const { enable, message } = useReminders();
  const [allowed, setAllowed] = useState<Record<Kind, boolean | null>>({
    notifications: null,
    microphone: null,
    exactAlarms: null,
  });
  const [dialog, setDialog] = useState<Kind | null>(null);
  const [error, setError] = useState("");
  const opening = useRef(false);
  const readStatus = useCallback(async () => {
    const results = await Promise.allSettled([
      reminderPermissionStatus(),
      microphonePermissionStatus(),
      exactAlarmPermissionStatus(),
    ]);
    setAllowed({
      notifications:
        results[0].status === "fulfilled" ? results[0].value.allowed : null,
      microphone:
        results[1].status === "fulfilled" ? results[1].value.allowed : null,
      exactAlarms:
        results[2].status === "fulfilled" ? results[2].value.allowed : null,
    });
    setError(
      results.some((result) => result.status === "rejected")
        ? "No se pudo comprobar algún permiso, toca su tarjeta para reintentar."
        : "",
    );
  }, []);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      const refresh = () => {
        if (live) void readStatus();
      };
      refresh();
      const subscription = AppState.addEventListener("change", (state) => {
        if (state === "active") refresh();
      });
      return () => {
        live = false;
        subscription.remove();
      };
    }, [readStatus]),
  );

  async function manage(kind: Kind) {
    if (opening.current) return;
    softTick();
    opening.current = true;
    try {
      const status = await statusFor[kind]();
      if (status.allowed) await Linking.openSettings();
      else setDialog(kind);
    } catch {
      Alert.alert(
        "Permiso no disponible",
        "No se pudo consultar el permiso, revisa que tengas instalada una compilación compatible de Plan Z.",
      );
    } finally {
      opening.current = false;
    }
  }
  function granted() {
    const kind = dialog;
    setDialog(null);
    void readStatus();
    if (kind === "notifications" || kind === "exactAlarms") void enable();
  }

  return (
    <View style={styles.section}>
      <Text
        accessibilityRole="header"
        style={[styles.heading, { color: colors.text }]}
      >
        Permisos
      </Text>
      {(["notifications", "microphone", ...(exactAlarmsSupported ? ["exactAlarms" as const] : [])] as const).map((kind) => {
        const active = allowed[kind];
        const color =
          active === null
            ? colors.secondaryText
            : active
              ? colors.forest
              : colors.wood;
        const title = kind === "exactAlarms" ? "Avisos precisos" : kind === "notifications" ? "Notificaciones" : "Micrófono";
        const open = () => {
          void manage(kind);
        };
        return (
          <Pressable
            key={kind}
            accessibilityRole="button"
            accessibilityLabel={`${title}, ${active === null ? "estado desconocido" : active ? "habilitado" : "sin permiso"}`}
            accessibilityHint="Toca para administrar el permiso"
            accessibilityActions={[
              { name: "activate", label: "Administrar permiso" },
            ]}
            onAccessibilityAction={open}
            onAccessibilityTap={open}
            onPress={open}
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={[styles.accent, { backgroundColor: color }]} />
            <View style={styles.status}>
            <Ionicons
              name={
                kind === "exactAlarms" ? "alarm-outline" : kind === "notifications"
                  ? "notifications-outline"
                  : "mic-outline"
              }
              size={23}
              color={color}
            />
              <Text style={[styles.statusText, { color: colors.secondaryText }]}>
                {active === null
                  ? "Sin comprobar"
                  : active
                    ? "Habilitado"
                    : "Sin permiso"}
              </Text>
            </View>
            <View style={styles.info}>
              <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
            </View>
            <View style={styles.checkbox}>
            <Ionicons
              name={active ? "checkbox" : "square-outline"}
              size={30}
              color={color}
            />
            </View>
          </Pressable>
        );
      })}
      {!!error && (
        <Text accessibilityRole="alert" style={{ color: colors.text }}>
          {error}
        </Text>
      )}
      {!!message && <Text accessibilityLiveRegion="polite" style={{ color: colors.secondaryText, fontSize: 12, lineHeight: 19 }}>{message}</Text>}
      {dialog === "notifications" && (
        <NotificationPermissionDialog
          onClose={() => setDialog(null)}
          onGranted={granted}
        />
      )}
      {dialog === "microphone" && (
        <MicrophonePermissionDialog
          onClose={() => setDialog(null)}
          onGranted={granted}
        />
      )}
      {dialog === "exactAlarms" && <ExactAlarmPermissionDialog onClose={() => setDialog(null)} onGranted={granted} />}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  heading: { fontSize: 20, fontWeight: "700" },
  card: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 15,
    paddingRight: 12,
    gap: 10,
    overflow: "hidden",
    minHeight: 76,
  },
  accent: { width: 6, alignSelf: "stretch" },
  status: { width: 72, gap: 6, paddingVertical: 10 },
  statusText: { fontSize: 11 },
  info: { flex: 1, minWidth: 0, gap: 5 },
  title: { fontSize: 14, fontWeight: "bold" },
  checkbox: { minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center" },
});
