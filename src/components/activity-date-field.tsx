import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useAppTheme } from "@/contexts/app-theme";
import { dateKey, parseActivityDate } from "@/utils/activity";
import { addMonths } from "@/utils/calendar";
import { localDate } from "@/utils/activity-progress";
import { softTick } from "@/utils/haptics";
import CalendarGrid from "./calendar-grid";
import Wheel from "./picker-wheel";

const MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
export default function ActivityDateField({ value, onChange, disabled, allowedPastDate }: {
  value: string; onChange: (value: string) => void; disabled: boolean; allowedPastDate?: string;
}) {
  const { colors, darkMode } = useAppTheme();
  const [open, setOpen] = useState(false);
  const [jump, setJump] = useState(false);
  const [minimumDay, setMinimumDay] = useState(() => dateKey(new Date()));
  const [draft, setDraft] = useState(() => new Date());
  const [month, setMonth] = useState(() => new Date());
  const accent = darkMode ? colors.grass : colors.forest;
  const earliest = allowedPastDate && allowedPastDate < minimumDay ? allowedPastDate : minimumDay;
  const firstMonth = earliest.slice(0, 7);
  const previous = addMonths(month, -1);
  const previousDisabled = dateKey(previous).slice(0, 7) < firstMonth;
  const earliestYear = Number(earliest.slice(0, 4));
  const year = month.getFullYear();
  function changeMonth(next: Date) {
    if (dateKey(next).slice(0, 7) >= firstMonth) { softTick(); setMonth(next); }
  }
  return <View>
    <Pressable disabled={disabled} accessibilityRole="button" accessibilityLabel={`Seleccionar fecha: ${value}`}
      accessibilityState={{ expanded: open, disabled }} onPress={() => {
        Keyboard.dismiss();
        const today = dateKey(new Date());
        const parsed = parseActivityDate(value);
        const selected = parsed && (dateKey(parsed) >= today || dateKey(parsed) === allowedPastDate) ? parsed : localDate(today);
        setMinimumDay(today); setDraft(selected); setMonth(selected); setJump(false); setOpen(true);
      }} style={[styles.toggle, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={{ color: colors.text, flex: 1 }}>{value || "Seleccionar fecha"}</Text>
      <Ionicons name="calendar-outline" size={23} color={accent} />
    </Pressable>
    <Modal visible={open && !disabled} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={styles.backdrop}><ScrollView contentContainerStyle={styles.scroll}>
        <View accessibilityViewIsModal style={[styles.card, { backgroundColor: colors.surface }]}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>Elige una fecha</Text>
          <View style={styles.header}>
            <Pressable accessibilityRole="button" accessibilityLabel="Mes anterior" disabled={previousDisabled} onPress={() => changeMonth(previous)} style={[styles.control, { opacity: previousDisabled ? 0.3 : 1 }]}>
              <Ionicons name="chevron-back" size={23} color={colors.text} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Elegir mes y año" accessibilityState={{ expanded: jump }} onPress={() => setJump(!jump)} style={styles.month}>
              <Text style={{ color: colors.text, fontSize: 17, fontWeight: "700", textAlign: "center" }}>{MONTHS[month.getMonth()]} {year}</Text>
              <Ionicons name={jump ? "chevron-up" : "chevron-down"} size={16} color={accent} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Mes siguiente" onPress={() => changeMonth(addMonths(month, 1))} style={styles.control}>
              <Ionicons name="chevron-forward" size={23} color={colors.text} />
            </Pressable>
          </View>
          {jump && <View style={styles.header}>
            <Wheel label="Mes" selected={month.getMonth()} items={MONTHS.map((label, index) => ({ value: index, label }))} onSelect={next => {
              const candidate = new Date(year, next, 1, 12);
              setMonth(dateKey(candidate).slice(0, 7) < firstMonth ? localDate(earliest) : candidate);
            }} haptic />
            <Wheel label="Año" selected={year} items={Array.from({ length: Math.max(earliestYear + 30, year) - earliestYear + 1 }, (_, index) => ({ value: earliestYear + index, label: String(earliestYear + index) }))}
              onSelect={next => {
                const candidate = new Date(next, month.getMonth(), 1, 12);
                setMonth(dateKey(candidate).slice(0, 7) < firstMonth ? localDate(earliest) : candidate);
              }} haptic />
          </View>}
          <CalendarGrid month={month} selectedDay={dateKey(draft)} today={minimumDay} minimumDay={minimumDay} allowedPastDay={allowedPastDate}
            onSelect={date => { softTick(); setDraft(date); }} />
          <Pressable accessibilityRole="button" onPress={() => { const today = localDate(dateKey(new Date())); setMinimumDay(dateKey(today)); setDraft(today); setMonth(today); }} style={styles.control}>
            <Text style={{ color: accent, fontWeight: "600" }}>Ir a hoy</Text>
          </Pressable>
          <Text accessibilityLiveRegion="polite" style={{ color: colors.secondaryText, textAlign: "center" }}>{draft.toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</Text>
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={styles.action}><Text style={{ color: colors.secondaryText }}>Cancelar</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => {
              const today = dateKey(new Date());
              const selected = dateKey(draft) >= today || dateKey(draft) === allowedPastDate ? draft : localDate(today);
              const [y, m, d] = dateKey(selected).split("-");
              onChange(`${d}/${m}/${y}`); setOpen(false);
            }} style={[styles.action, { backgroundColor: colors.forest, borderRadius: 12 }]}><Text style={{ color: "white", fontWeight: "700" }}>Usar fecha</Text></Pressable>
          </View>
        </View>
      </ScrollView></View>
    </Modal>
  </View>;
}
const styles = StyleSheet.create({
  toggle: { flexDirection: "row", gap: 12, paddingHorizontal: 14, minHeight: 52, borderWidth: 1, borderRadius: 14, alignItems: "center" },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)" },
  scroll: { flexGrow: 1, justifyContent: "center", alignItems: "center", padding: 20 },
  card: { width: "100%", maxWidth: 420, borderRadius: 24, padding: 16, gap: 14 },
  title: { fontSize: 23, fontWeight: "700", textAlign: "center" },
  header: { flexDirection: "row", alignItems: "center", gap: 4 },
  month: { flex: 1, minHeight: 44, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6 },
  control: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8 },
  action: { minHeight: 48, justifyContent: "center", paddingHorizontal: 16 },
});
