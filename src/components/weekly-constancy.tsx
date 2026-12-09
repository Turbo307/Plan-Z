import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useAppTheme } from "@/contexts/app-theme";
import ActivityEditTarget from "@/components/activity-edit-target";
import { LISTS } from "@/utils/activity";
import {
  localDate,
  summarizeOccurrences,
  type VisibleOccurrence,
} from "@/utils/activity-progress";

type Props = {
  entries: VisibleOccurrence[];
  dates: Date[];
  today: string;
  onChangeWeek: (direction: number) => void;
};

export default function WeeklyConstancy({
  entries,
  dates,
  today,
  onChangeWeek,
}: Props) {
  const { colors } = useAppTheme();
  const summary = summarizeOccurrences(entries, today);
  const shortDate = (date: Date) =>
    date.toLocaleDateString("es-MX", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  const metrics = [
    { label: "Realizadas", value: summary.completed },
    { label: "No realizadas", value: summary.missed },
    { label: "Pendientes", value: summary.pending },
  ];

  return (
    <View style={styles.section}>
      <View style={styles.heading}>
        <Text
          accessibilityRole="header"
          style={[styles.title, { color: colors.text }]}
        >
          Constancia semanal
        </Text>
        <View style={styles.controls}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Semana anterior"
            onPress={() => onChangeWeek(-1)}
            style={styles.control}
          >
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Semana siguiente"
            onPress={() => onChangeWeek(1)}
            style={styles.control}
          >
            <Ionicons name="chevron-forward" size={22} color={colors.text} />
          </Pressable>
        </View>
      </View>
      <Text style={[styles.description, { color: colors.secondaryText }]}>
        {shortDate(dates[0])} – {shortDate(dates[6])}
      </Text>

      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <View style={styles.scoreRow}>
          <View style={styles.flex}>
            <Text style={[styles.description, { color: colors.secondaryText }]}>
              {summary.evaluated
                ? `${summary.completed} de ${summary.evaluated} actividades evaluadas`
                : "Sin actividades evaluadas"}
            </Text>
          </View>
          <Text style={[styles.score, { color: colors.text }]}>
            {summary.percentage === null ? "—" : `${summary.percentage}%`}
          </Text>
        </View>
        <ProgressBar percentage={summary.percentage} />
        <View style={styles.metrics}>
          {metrics.map((metric) => (
            <View
              key={metric.label}
              style={[styles.metric, { backgroundColor: colors.background }]}
            >
              <Text style={[styles.metricValue, { color: colors.text }]}>
                {metric.value}
              </Text>
              <Text
                style={[styles.metricLabel, { color: colors.secondaryText }]}
              >
                {metric.label}
              </Text>
            </View>
          ))}
        </View>
        <Text style={[styles.description, { color: colors.secondaryText }]}>
          {summary.total === 0
            ? "No tienes actividades programadas para esta semana."
            : "El porcentaje considera las realizadas y las no realizadas de dias terminados."}
        </Text>
        {summary.untracked > 0 && (
          <Text style={[styles.description, { color: colors.secondaryText }]}>
            {summary.untracked} actividades anteriores al inicio del seguimiento
            no entran en el porcentaje.
          </Text>
        )}
      </View>

      {LISTS.map((list) => {
        const categoryEntries = entries.filter((entry) => entry.list === list);
        const category = summarizeOccurrences(categoryEntries, today);
        const completed = categoryEntries.filter(
          (entry) => entry.tracked && entry.completedAt !== null,
        );
        return (
          <View
            key={list}
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.scoreRow}>
              <Text
                style={[
                  styles.categoryTitle,
                  styles.flex,
                  { color: colors.text },
                ]}
              >
                {list}
              </Text>
              <Text style={[styles.categoryScore, { color: colors.text }]}>
                {category.percentage === null ? "—" : `${category.percentage}%`}
              </Text>
            </View>
            <ProgressBar percentage={category.percentage} />
            <Text style={[styles.description, { color: colors.secondaryText }]}>
              {category.total === 0
                ? "Sin actividades esta semana"
                : `${category.completed} realizadas · ${category.missed} no realizadas · ${category.pending} pendientes`}
            </Text>
            {category.untracked > 0 && (
              <Text
                style={[styles.description, { color: colors.secondaryText }]}
              >
                {category.untracked} sin seguimiento anterior
              </Text>
            )}
            {completed.length > 0 && (
              <View
                style={[styles.completedList, { borderColor: colors.border }]}
              >
                <Text style={[styles.listTitle, { color: colors.text }]}>
                  Actividades realizadas
                </Text>
                {completed.map((entry) => (
                  <ActivityEditTarget
                    key={`${entry.activityId}-${entry.date}`}
                    activityId={entry.activityId}
                    title={entry.title}
                    style={styles.completedRow}
                  >
                    <Ionicons
                      name="checkmark-circle-outline"
                      size={19}
                      color={colors.text}
                    />
                    <Text
                      style={[styles.completedTitle, { color: colors.text }]}
                    >
                      {entry.title}
                    </Text>
                    <Text
                      style={[
                        styles.description,
                        { color: colors.secondaryText },
                      ]}
                    >
                      {localDate(entry.date).toLocaleDateString("es-MX", {
                        weekday: "short",
                        day: "numeric",
                      })}
                    </Text>
                  </ActivityEditTarget>
                ))}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

function ProgressBar({ percentage }: { percentage: number | null }) {
  const { colors } = useAppTheme();
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Porcentaje de constancia"
      accessibilityValue={
        percentage === null
          ? { text: "Sin actividades evaluadas" }
          : { min: 0, max: 100, now: percentage }
      }
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percentage ?? undefined}
      aria-valuetext={
        percentage === null ? "Sin actividades evaluadas" : `${percentage}%`
      }
      style={[styles.track, { backgroundColor: colors.background }]}
    >
      <View
        style={[
          styles.fill,
          { width: `${percentage ?? 0}%`, backgroundColor: colors.text },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  heading: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { fontSize: 22, fontWeight: "700", flex: 1 },
  controls: { flexDirection: "row" },
  control: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  description: { fontSize: 12, lineHeight: 19, flexShrink: 1 },
  card: { padding: 18, borderRadius: 18, borderWidth: 1, gap: 14 },
  scoreRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flexWrap: "wrap",
  },
  flex: { flex: 1, minWidth: 120, gap: 4 },
  scoreLabel: { fontSize: 15, fontWeight: "600" },
  score: { fontSize: 36, fontWeight: "800" },
  track: { height: 8, borderRadius: 4, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 4 },
  metrics: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  metric: {
    flex: 1,
    minWidth: 75,
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderRadius: 12,
    alignItems: "center",
    gap: 4,
  },
  metricValue: { fontSize: 23, fontWeight: "700" },
  metricLabel: { fontSize: 11, textAlign: "center" },
  categoryTitle: { fontSize: 17, fontWeight: "700" },
  categoryScore: { fontSize: 22, fontWeight: "700" },
  completedList: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    gap: 10,
  },
  listTitle: { fontSize: 12, fontWeight: "600" },
  completedRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  completedTitle: { flex: 1, fontSize: 13, lineHeight: 19 },
});
