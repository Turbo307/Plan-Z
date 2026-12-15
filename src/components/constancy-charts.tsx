import { useMemo } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useAppTheme } from "@/contexts/app-theme";
import { localDate, summarizeOccurrences, type VisibleOccurrence } from "@/utils/activity-progress";
import { monthDates, WEEKDAY_INITIALS } from "@/utils/calendar";
import { dailyConstancy, describeConstancy } from "@/utils/constancy";
import CalendarGrid from "./calendar-grid";

type Props = {
  entries: VisibleOccurrence[]; dates: Date[]; month: Date; today: string;
  selectedDay: string; onSelect: (date: Date) => void; onChangeWeek: (direction: number) => void;
};
export default function ConstancyCharts({ entries, dates, month, today, selectedDay, onSelect, onChangeWeek }: Props) {
  const { colors, darkMode } = useAppTheme();
  const week = useMemo(() => dailyConstancy(entries, dates, today), [entries, dates, today]);
  const monthlyDates = useMemo(() => monthDates(month), [month]);
  const monthly = useMemo(() => dailyConstancy(entries, monthlyDates, today), [entries, monthlyDates, today]);
  const byDate = new Map(monthly.map(day => [day.date, day]));
  const max = Math.max(1, ...week.map(day => day.tracked));
  const selected = [...week, ...monthly].find(day => day.date === selectedDay);
  const weekKeys = new Set(week.map(day => day.date));
  const monthKeys = new Set(monthly.map(day => day.date));
  const weekSummary = summarizeOccurrences(entries.filter(entry => weekKeys.has(entry.date)), today);
  const monthSummary = summarizeOccurrences(entries.filter(entry => monthKeys.has(entry.date)), today);
  const activeWeek = week.filter(day => !day.future && day.completed > 0).length;
  const activeMonth = monthly.filter(day => !day.future && day.completed > 0).length;
  const completedColor = darkMode ? colors.grass : colors.forest;
  const pendingColor = darkMode ? "#435D50" : "#D8DDCA";
  const heat = darkMode ? ["#294438", "#365541", "#486A4C", "#63845C", "#91B879"]
    : ["#F5EED9", "#DCE7CA", "#B7CD9B", "#7EA56F", "#315E43"];
  const selectedLabel = localDate(selectedDay).toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" });

  return <View style={styles.section}>
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.heading}>
        <View style={styles.flex}><Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>Tu semana</Text>
          <Text style={[styles.description, { color: colors.secondaryText }]}>{dates[0].toLocaleDateString("es-MX", { day: "numeric", month: "short" })} – {dates[6].toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" })}</Text></View>
        <Pressable accessibilityRole="button" accessibilityLabel="Gráfica de la semana anterior" onPress={() => onChangeWeek(-1)} style={styles.control}><Ionicons name="chevron-back" size={22} color={colors.text} /></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Gráfica de la semana siguiente" onPress={() => onChangeWeek(1)} style={styles.control}><Ionicons name="chevron-forward" size={22} color={colors.text} /></Pressable>
      </View>
      <View style={styles.bars}>{week.map((day, index) => {
        const segments = [
          { count: day.pending, color: pendingColor },
          { count: day.missed, color: colors.wood },
          { count: day.completed, color: completedColor },
        ];
        return <Pressable key={day.date} accessibilityRole="button" accessibilityState={{ selected: selectedDay === day.date }}
          accessibilityLabel={`${localDate(day.date).toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" })}, ${describeConstancy(day)}`}
          onPress={() => onSelect(localDate(day.date))} style={[styles.barColumn, { borderColor: selectedDay === day.date ? colors.border : "transparent" }]}>
          <Text style={[styles.count, { color: colors.secondaryText }]}>{day.tracked ? day.future ? day.tracked : `${day.completed}/${day.tracked}` : "—"}</Text>
          <View style={styles.barArea}><View style={[styles.bar, { height: Math.max(3, day.tracked / max * 112), backgroundColor: colors.background }]}>
            {segments.filter(segment => segment.count > 0).map((segment, segmentIndex) => <View key={segmentIndex} style={{ height: `${segment.count / day.tracked * 100}%`, backgroundColor: segment.color }} />)}
          </View></View>
          <Text style={{ color: colors.text, fontSize: 12, fontWeight: "600" }}>{WEEKDAY_INITIALS[index]}</Text>
          <Text style={[styles.count, { color: colors.secondaryText }]}>{localDate(day.date).getDate()}</Text>
        </Pressable>;
      })}</View>
      <View style={styles.legend}>
        <Legend color={completedColor} label="Realizadas" /><Legend color={colors.wood} label="No realizadas" /><Legend color={pendingColor} label="Pendientes" />
      </View>
      <View style={styles.metrics}>
        <Metric value={weekSummary.percentage === null ? "—" : `${weekSummary.percentage}%`} label="Constancia evaluada" />
        <Metric value={String(activeWeek)} label="Días con avances" />
      </View>
      <Text style={[styles.description, { color: colors.secondaryText }]}>La altura muestra cuántas actividades tienes; las cifras indican realizadas / programadas. Hoy es provisional.</Text>
    </View>

    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>Tu mes en colores</Text>
      <Text style={[styles.description, { color: colors.secondaryText }]}>{month.toLocaleDateString("es-MX", { month: "long", year: "numeric" })} · Toca un día para ver su avance</Text>
      <CalendarGrid month={month} selectedDay={selectedDay} today={today} onSelect={onSelect} decorateDay={key => {
        const day = byDate.get(key)!;
        return { backgroundColor: heat[day.intensity],
          color: darkMode ? day.intensity >= 3 ? "#102320" : colors.text : day.intensity === 4 ? "#FFFFFF" : colors.text,
          caption: day.future ? "·" : day.percentage !== null ? `${day.percentage}%` : day.untracked ? "?" : "—",
          description: describeConstancy(day) };
      }} />
      <View style={styles.legend}><Text style={[styles.description, { color: colors.secondaryText }]}>Menos</Text>
        {heat.map((color, index) => <View key={color} accessibilityLabel={`Nivel ${index} de 4`} style={[styles.swatch, { backgroundColor: color, borderColor: colors.border }]} />)}
        <Text style={[styles.description, { color: colors.secondaryText }]}>Más constancia</Text></View>
      <Text style={[styles.description, { color: colors.secondaryText }]}>— Sin actividades · ? Sin seguimiento · 0% Ninguna realizada. Las fechas futuras no se evalúan.</Text>
      <View style={styles.metrics}>
        <Metric value={monthSummary.percentage === null ? "—" : `${monthSummary.percentage}%`} label="Constancia evaluada" />
        <Metric value={String(activeMonth)} label="Días con avances" />
      </View>
      {selected && <View accessibilityLiveRegion="polite" style={[styles.detail, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.text, fontWeight: "700", fontSize: 13 }}>{selectedLabel}{selectedDay === today ? " · Provisional" : ""}</Text>
        <Text style={[styles.description, { color: colors.secondaryText }]}>{describeConstancy(selected)}</Text>
      </View>}
      <Text style={[styles.description, { color: colors.secondaryText }]}>El resumen evalúa las realizadas y las no realizadas de días terminados; las pendientes de hoy no penalizan. El color de hoy muestra su avance provisional.</Text>
    </View>
  </View>;
}
function Legend({ color, label }: { color: string; label: string }) {
  const { colors } = useAppTheme();
  return <View style={styles.legendItem}><View style={[styles.dot, { backgroundColor: color }]} /><Text style={{ color: colors.secondaryText, fontSize: 10 }}>{label}</Text></View>;
}
function Metric({ value, label }: { value: string; label: string }) {
  const { colors } = useAppTheme();
  return <View style={[styles.metric, { backgroundColor: colors.background }]}><Text style={{ color: colors.text, fontSize: 25, fontWeight: "800" }}>{value}</Text><Text style={[styles.description, { color: colors.secondaryText }]}>{label}</Text></View>;
}
const styles = StyleSheet.create({
  section: { gap: 20 },
  card: { padding: 16, borderRadius: 20, borderWidth: 1, gap: 14 },
  heading: { flexDirection: "row", alignItems: "center", gap: 2 },
  title: { fontSize: 20, fontWeight: "700" },
  description: { fontSize: 12, lineHeight: 19 },
  flex: { flex: 1, gap: 4 },
  control: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  bars: { flexDirection: "row", gap: 2, alignItems: "flex-end" },
  barColumn: { flex: 1, minWidth: 0, alignItems: "center", borderWidth: 1, borderRadius: 10, paddingVertical: 8, gap: 5 },
  count: { fontSize: 10 },
  barArea: { height: 112, width: "100%", alignItems: "center", justifyContent: "flex-end" },
  bar: { width: "65%", maxWidth: 28, borderTopLeftRadius: 5, borderTopRightRadius: 5, overflow: "hidden" },
  legend: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  dot: { width: 8, height: 8, borderRadius: 3 },
  swatch: { width: 16, height: 16, borderRadius: 4, borderWidth: StyleSheet.hairlineWidth },
  metrics: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  metric: { flex: 1, minWidth: 100, padding: 12, borderRadius: 14, gap: 4 },
  detail: { padding: 12, borderRadius: 14, gap: 6 },
});
