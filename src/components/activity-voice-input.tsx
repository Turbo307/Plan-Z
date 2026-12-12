import { useAppTheme } from "@/contexts/app-theme";
import {
  FLOATING_ACTION,
  useFloatingActions,
} from "@/contexts/floating-actions";
import type { useActivityVoice } from "@/hooks/use-activity-voice";
import { heavyClick, lightClick } from "@/utils/haptics";
import { Ionicons } from "@expo/vector-icons";
import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import MicrophonePermissionDialog from "./microphone-permission-dialog";

type Voice = ReturnType<typeof useActivityVoice>;

export function ActivityVoiceButton({
  voice,
  disabled,
  onStart,
}: {
  voice: Voice;
  disabled: boolean;
  onStart: () => void;
}) {
  const started = useRef(false);
  const longPressed = useRef(false);
  const { right, bottomWithoutTabs } = useFloatingActions();
  const [holding, setHolding] = useState(false);
  const unavailable = disabled || (voice.phase !== "idle" && !holding);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Dictar actividad"
      accessibilityHint="Mantén presionado para dictar y suelta para reemplazar los campos del formulario."
      accessibilityState={{
        disabled: unavailable,
        busy: voice.phase !== "idle",
      }}
      disabled={unavailable}
      delayLongPress={250}
      onPressIn={() => {
        longPressed.current = false;
      }}
      onPress={() => {
        if (!longPressed.current) void voice.checkMicrophoneAccess();
      }}
      onLongPress={() => {
        longPressed.current = true;
        started.current = true;
        setHolding(true);
        heavyClick();
        onStart();
      }}
      onPressOut={() => {
        if (!started.current) return;
        started.current = false;
        setHolding(false);
        voice.release();
        lightClick();
      }}
      style={({ pressed }) => [
        styles.floatingButton,
        {
          right,
          bottom: bottomWithoutTabs,
          backgroundColor: pressed && holding ? "#A61E1E" : "#C62828",
          opacity: unavailable ? 0.5 : 1,
          transform: [{ scale: pressed ? 0.96 : 1 }],
        },
      ]}
    >
      <Ionicons name="mic" size={32} color="#FFFFFF" />
    </Pressable>
  );
}

export default function ActivityVoiceInput({
  voice,
  disabled,
  applied,
}: {
  voice: Voice;
  disabled: boolean;
  applied: boolean;
}) {
  const { colors, darkMode } = useAppTheme();
  const accent = darkMode ? colors.grass : colors.forest;
  const active = voice.phase !== "idle";
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        {active && <ActivityIndicator color={accent} />}
        <Text
          accessibilityLiveRegion="polite"
          style={[styles.help, { color: colors.text, flex: 1 }]}
        >
          {voice.phase === "preparing" || voice.phase === "downloading"
            ? (voice.preparation ?? "Preparando…")
            : voice.phase === "listening"
              ? "Escuchando …"
              : voice.phase === "finishing"
                ? "Terminando dictado… Suelta el micrófono si aún lo mantienes pulsado"
                : applied
                  ? "Revisa los campos antes de guardar porque otro dictado los reemplazará ..."
                  : "Mantén pulsado el micrófono para dictar ..."}
        </Text>
      </View>
      {!!voice.transcript && (
        <ScrollView style={styles.transcript} nestedScrollEnabled>
          <Text
            selectable
            accessibilityLiveRegion="polite"
            style={[styles.help, { color: "#C62828" }]}
          >
            {voice.transcript}
          </Text>
        </ScrollView>
      )}
      {voice.error && (
        <Text
          accessibilityRole="alert"
          style={[styles.help, { color: colors.text }]}
        >
          {voice.error}
        </Text>
      )}
      {voice.notice && (
        <Text
          accessibilityLiveRegion="polite"
          style={[styles.help, { color: colors.text }]}
        >
          {voice.notice}
        </Text>
      )}
      {voice.microphoneSettingsRequired && !active && (
        <MicrophonePermissionDialog
          onClose={voice.dismissMicrophonePermission}
          onGranted={() => {
            void voice.checkMicrophoneAccess();
          }}
        />
      )}
      {voice.downloadLocale && !active && (
        <Pressable
          accessibilityRole="button"
          disabled={disabled}
          onPress={() => {
            void voice.downloadSpanish();
          }}
          style={[styles.download, { borderColor: colors.border }]}
        >
          <Ionicons name="download-outline" size={21} color={accent} />
          <Text style={{ color: colors.text, fontWeight: "600" }}>
            Descargar español
          </Text>
        </Pressable>
      )}
      {voice.phase === "downloading" && (
        <Pressable
          accessibilityRole="button"
          onPress={voice.cancel}
          style={styles.download}
        >
          <Text style={{ color: colors.text }}>Dejar de esperar</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, gap: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  help: { fontSize: 14, lineHeight: 21 },
  transcript: { maxHeight: 100 },
  download: {
    minHeight: 48,
    borderRadius: 12,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },

  floatingButton: {
    position: "absolute",
    width: FLOATING_ACTION.size,
    height: FLOATING_ACTION.size,
    borderRadius: FLOATING_ACTION.size / 2,
    justifyContent: "center",
    alignItems: "center",
    elevation: 5,
  },
});
