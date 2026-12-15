import { Pressable, StyleSheet, Text, View } from "react-native";
import { useAppTheme } from "@/contexts/app-theme";
import { dateKey } from "@/utils/activity";
import { monthGrid, WEEKDAY_INITIALS } from "@/utils/calendar";

type Decoration = { backgroundColor: string; color: string; caption?: string; description: string };
export default function CalendarGrid({ month, selectedDay, today, minimumDay, allowedPastDay, onSelect, decorateDay }: {
  month: Date; selectedDay: string; today: string; minimumDay?: string; allowedPastDay?: string;
  onSelect: (date: Date) => void; decorateDay?: (key: string) => Decoration;
}) {
  const { colors } = useAppTheme();
  return <View>
    <View style={styles.row}>{WEEKDAY_INITIALS.map((label, index) => <Text key={index} style={[styles.weekday, { color: colors.secondaryText }]}>{label}</Text>)}</View>
    <View style={styles.grid}>{monthGrid(month).map((date, index) => {
      if (!date) return <View key={`empty-${index}`} style={styles.cell} />;
      const key = dateKey(date);
      const selected = key === selectedDay;
      const disabled = !!minimumDay && key < minimumDay && key !== allowedPastDay;
      const decoration = decorateDay?.(key);
      const backgroundColor = decoration?.backgroundColor ?? (selected ? colors.forest : "transparent");
      const color = decoration?.color ?? (selected ? "#FFFFFF" : colors.text);
      return <View key={key} style={styles.cell}>
        <Pressable accessibilityRole="button" disabled={disabled} accessibilityState={{ selected, disabled }}
          accessibilityLabel={`${date.toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}${key === today ? ", hoy" : ""}${decoration ? `, ${decoration.description}` : ""}`}
          onPress={() => onSelect(date)}
          style={[styles.day, { backgroundColor, opacity: disabled ? 0.3 : 1, borderColor: selected || key === today ? colors.border : "transparent", borderWidth: selected ? 2 : 1 }]}>
          <Text style={[styles.number, { color }]}>{date.getDate()}</Text>
          {decoration?.caption !== undefined ? <Text style={[styles.caption, { color }]}>{decoration.caption}</Text>
            : <View style={[styles.dot, { backgroundColor: key === today ? color : "transparent" }]} />}
        </Pressable>
      </View>;
    })}</View>
  </View>;
}
const styles = StyleSheet.create({
  row: { flexDirection: "row", marginBottom: 8 },
  weekday: { width: "14.285714%", textAlign: "center", fontSize: 12, fontWeight: "600" },
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: 4 },
  cell: { width: "14.285714%", paddingHorizontal: 2 },
  day: { minHeight: 46, borderRadius: 11, justifyContent: "center", alignItems: "center", paddingVertical: 5, gap: 3 },
  number: { fontSize: 14, fontWeight: "600" },
  caption: { fontSize: 9 },
  dot: { width: 4, height: 4, borderRadius: 2 },
});
