import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Pressable, StyleSheet } from "react-native";

import { useActivities } from "@/contexts/activities";
import { useAppTheme } from "@/contexts/app-theme";
import { occurrenceKey, type VisibleOccurrence } from "@/utils/activity-progress";
import { selectionTick } from "@/utils/haptics";

export default function ActivityCompletion({ entry, today }: { entry: VisibleOccurrence; today: string }) {
  const { colors } = useAppTheme();
  const { activities, setActivityCompleted, pendingCompletions } = useActivities();
  const saving = pendingCompletions.has(occurrenceKey(entry.activityId, entry.date));
  const completed = entry.completedAt !== null;
  const statusColor = completed ? colors.forest : colors.wood;
  const archived = !activities.some((activity) => activity.id === entry.activityId);
  const unavailable = archived || !entry.tracked || entry.date > today;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={`${entry.title}, ${entry.date}`}
      accessibilityHint={archived ? "Actividad eliminada; el historial se conserva" : unavailable ? (!entry.tracked ? "Fecha anterior al inicio del seguimiento" : "Disponible el día de la actividad") : "Toca para cambiar si está realizada"}
      accessibilityState={{ checked: completed, disabled: unavailable || saving, busy: saving }}
      aria-checked={completed}
      aria-disabled={unavailable || saving}
      aria-busy={saving}
      disabled={unavailable || saving}
      onPress={() => {
        if (unavailable || saving) return;
        if (!completed) selectionTick();
        void setActivityCompleted(entry.activityId, entry.date, !completed);
      }}
      style={[styles.checkbox, { opacity: unavailable ? 0.4 : 1 }]}
    >
      {saving ? <ActivityIndicator color={statusColor} /> : (
        <Ionicons name={completed ? "checkbox" : "square-outline"} size={30} color={statusColor} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  checkbox: { minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center" },
});
