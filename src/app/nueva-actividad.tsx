import ActivityForm from "@/components/activity-form";
import { useActivities } from "@/contexts/activities";
import { useAppTheme } from "@/contexts/app-theme";
import { useOnline } from "@/contexts/online";
import { loadActivity } from "@/services/activities";
import type { SavedActivity } from "@/utils/activity";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

// Mantiene el formulario de edicn cargado durante las reconexiones, de modo que su borrador permanezca en la memoria
function EditActivity({ id }: { id: string }) {
  const { activities } = useActivities();
  const { colors } = useAppTheme();
  const { available } = useOnline();
  const [activity, setActivity] = useState<SavedActivity | null>(
    () => activities.find((entry) => entry.id === id) ?? null,
  );
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const selectedActivity = activity ?? activities.find(entry => entry.id === id);
  useEffect(() => {
    if (selectedActivity || !available) return;
    const controller = new AbortController();
    loadActivity(id, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setActivity(value);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError(
            "Esta actividad no está disponible. Puedes reintentar o volver.",
          );
      });
    return () => {
      controller.abort();
    };
  }, [id, selectedActivity, available, attempt]);
  if (selectedActivity) return <ActivityForm activity={selectedActivity} />;
  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: colors.background }]}
    >
      <View style={styles.message}>
        {error || !available ? (
          <Text
            accessibilityRole="alert"
            style={{ color: colors.text, textAlign: "center" }}
          >
            {error ?? "Esta actividad no está guardada en el dispositivo. Conéctate para descargarla."}
          </Text>
        ) : (
          <ActivityIndicator color={colors.text} />
        )}
        {error && (
          <Pressable
            accessibilityRole="button"
            style={styles.button}
            onPress={() => {
              setError(null);
              setAttempt((value) => value + 1);
            }}
          >
            <Text style={{ color: colors.text }}>Reintentar</Text>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          style={styles.button}
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace("/");
          }}
        >
          <Text style={{ color: colors.text }}>Volver</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}
export default function ActivityScreen() {
  const { activityId, date } = useLocalSearchParams<{
    activityId?: string;
    date?: string;
  }>();
  if (typeof activityId === "string")
    return <EditActivity key={activityId} id={activityId} />;
  return (
    <ActivityForm initialDate={typeof date === "string" ? date : undefined} />
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1 },
  message: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    gap: 16,
  },
  button: { minHeight: 48, padding: 12, justifyContent: "center" },
});
