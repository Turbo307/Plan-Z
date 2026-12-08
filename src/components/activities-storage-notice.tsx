import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { useActivities } from "@/contexts/activities";
import { useAppTheme } from "@/contexts/app-theme";

export default function ActivitiesStorageNotice() {
  const { ready, error, reload, completionError } = useActivities();
  const { colors } = useAppTheme();
  if (ready && !error) return completionError ? (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text accessibilityRole="alert" style={{ color: colors.text }}>{completionError}</Text>
    </View>
  ) : null;

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      {error ? (
        <>
          <Text accessibilityRole="alert" style={{ color: colors.text }}>{error}</Text>
          <Pressable accessibilityRole="button" onPress={reload} style={[styles.button, { backgroundColor: colors.forest }]}>
            <Text style={styles.buttonText}>Reintentar</Text>
          </Pressable>
        </>
      ) : (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.forest} />
          <Text style={{ color: colors.text }}>Cargando tus actividades…</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 18, gap: 12 },
  button: { minHeight: 44, borderRadius: 12, padding: 12, alignItems: "center", justifyContent: "center" },
  buttonText: { color: "#FFFFFF", fontWeight: "600", textAlign: "center" },
  loading: { flexDirection: "row", alignItems: "center", gap: 10 },
});
