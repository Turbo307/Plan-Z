import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import ActivityForm from "@/components/activity-form";
import { useActivities } from "@/contexts/activities";
import { useAppTheme } from "@/contexts/app-theme";

export default function ActivityScreen() {
  const { activityId, date } = useLocalSearchParams<{ activityId?: string; date?: string }>();
  const { activities, ready, error, reload } = useActivities();
  const { colors } = useAppTheme();
  const activity = typeof activityId === "string" ? activities.find((entry) => entry.id === activityId) : undefined;

  if (activityId !== undefined && (!ready || !activity)) {
    return (
      <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
        <View style={styles.message}>
          {!ready && !error ? <ActivityIndicator color={colors.text} /> : (
            <Text accessibilityRole="alert" style={{ color: colors.text, textAlign: "center" }}>{error ?? "Esta actividad ya no está disponible para editar."}</Text>
          )}
          {error && <Pressable accessibilityRole="button" onPress={reload} style={styles.button}><Text style={{ color: colors.text }}>Reintentar</Text></Pressable>}
          <Pressable accessibilityRole="button" onPress={() => { if (router.canGoBack()) router.back(); else router.replace("/"); }} style={styles.button}>
            <Text style={{ color: colors.text }}>Volver</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return <ActivityForm key={activity?.id ?? "new"} activity={activity} initialDate={typeof date === "string" ? date : undefined} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  message: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24, gap: 16 },
  button: { minHeight: 48, padding: 12, justifyContent: "center" },
});
