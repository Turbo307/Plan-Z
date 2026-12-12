import { getActivitySpeechModule } from "@/services/activity-speech";
import {
  ActivityVoiceSession,
  type VoiceResult,
} from "@/services/activity-voice-session";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { AppState, Platform } from "react-native";

export function useActivityVoice(
  onResult: (result: VoiceResult) => void,
  enabled: boolean,
) {
  const [session] = useState(
    () => new ActivityVoiceSession(getActivitySpeechModule, Platform.OS),
  );
  const state = useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );
  useEffect(() => {
    session.setResultHandler(onResult);
  }, [session, onResult]);
  useEffect(() => {
    if (!enabled) session.cancel();
  }, [session, enabled]);
  useFocusEffect(
    useCallback(() => {
      const subscription = AppState.addEventListener("change", (next) => {
        // Un diálogo de descarga del sistema puede enviar la app a segundo plano
        // El micrófono no está activo durante la descarga, así que se sigue esperando su estado de finalización
        if (session.getSnapshot().phase === "downloading") return;
        // Los diálogos de permisos pueden dejar iOS inactivo temporalmente durante la preparación.
        if (
          next === "background" ||
          (next === "inactive" && session.getSnapshot().phase !== "preparing")
        )
          session.cancel();
      });
      return () => {
        subscription.remove();
        session.cancel();
      };
    }, [session]),
  );
  return {
    ...state,
    start: session.start,
    startHeld: session.startHeld,
    checkMicrophoneAccess: session.checkMicrophoneAccess,
    dismissMicrophonePermission: session.dismissMicrophonePermission,
    release: session.release,
    stop: session.stop,
    cancel: session.cancel,
    downloadSpanish: session.downloadSpanish,
  };
}
