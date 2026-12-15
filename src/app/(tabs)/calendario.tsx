import { useMemo, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";

import ActivitiesNotice from "@/components/activities-notice";
import ConstancyCharts from "@/components/constancy-charts";
import WeeklyConstancy from "@/components/weekly-constancy";
import { useActivities } from "@/contexts/activities";
import { useAppTheme } from "@/contexts/app-theme";
import { useActivityRange } from "@/hooks/use-activity-range";
import { useLocalToday } from "@/hooks/use-local-today";
import { dateKey } from "@/utils/activity";
import { occurrencesForDates, weekDates } from "@/utils/activity-progress";
import { monthDates, monthRange } from "@/utils/calendar";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";

const DAYS = ["L", "M", "X", "J", "V", "S", "D"];

// compara fechas sin la hora
function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

// generar la cuadricula del mes
function getMonthDays(date: Date): (Date | null)[] {
  const year = date.getFullYear();
  const month = date.getMonth();

  const firstDay = new Date(year, month, 1, 12);
  const lastDay = new Date(year, month + 1, 0, 12);

  // alinea el primer dia con la semana desde lunes
  const offset = (firstDay.getDay() + 6) % 7;

  const days: (Date | null)[] = Array(offset).fill(null);

  for (let day = 1; day <= lastDay.getDate(); day++) {
    days.push(new Date(year, month, day, 12));
  }

  // completar la ultima fila
  while (days.length % 7 !== 0) {
    days.push(null);
  }

  return days;
}

// cambiar de mes respetando el dia cuando sea posible
function addMonths(date: Date, amount: number): Date {
  const year = date.getFullYear();
  const month = date.getMonth() + amount;

  const targetMonth = new Date(year, month, 1, 12);
  const lastDay = new Date(
    targetMonth.getFullYear(),
    targetMonth.getMonth() + 1,
    0,
    12,
  ).getDate();

  return new Date(
    targetMonth.getFullYear(),
    targetMonth.getMonth(),
    Math.min(date.getDate(), lastDay),
    12,
  );
}

export default function CalendarioScreen() {
  const { darkMode, colors } = useAppTheme();
  const { activities, occurrences, ready, refreshing, reload } =
    useActivities();
  const today = useLocalToday();
  const todayKey = dateKey(today);
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [showDetails, setShowDetails] = useState(false);

  const monthDays = getMonthDays(selectedDate);

  const monthTitle = selectedDate.toLocaleDateString("es-MX", {
    month: "long",
    year: "numeric",
  });

  const dates = useMemo(() => weekDates(selectedDate), [selectedDate]);
  const month = monthRange(selectedDate);
  const start =
    month.start < dateKey(dates[0]) ? month.start : dateKey(dates[0]);
  const end = month.end > dateKey(dates[6]) ? month.end : dateKey(dates[6]);
  useActivityRange(start, end);
  const chartDates = useMemo(
    () => [...monthDates(selectedDate), ...dates],
    [selectedDate, dates],
  );
  const chartEntries = useMemo(
    () => occurrencesForDates(activities, occurrences, chartDates),
    [activities, occurrences, chartDates],
  );
  const weekActivities = useMemo(
    () => occurrencesForDates(activities, occurrences, dates),
    [activities, occurrences, dates],
  );
  function formatDate(date: Date): string {
    return date.toLocaleDateString("es-MX", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }

  const changeMonth = (amount: number) => {
    setSelectedDate((previous) => addMonths(previous, amount));
  };

  const goToToday = () => {
    const current = new Date();
    setSelectedDate(current);
  };

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={[styles.screen, { backgroundColor: colors.background }]}
    >
      <StatusBar barStyle={darkMode ? "light-content" : "dark-content"} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              reload();
            }}
            tintColor={colors.forest}
            colors={[colors.forest]}
            progressBackgroundColor={colors.surface}
          />
        }
      >
        {/* encabezado */}
        <View style={styles.header}>
          <View style={styles.headerText}>
            {/* logo de plan-z */}
            <View style={styles.brand}>
              <MaterialCommunityIcons
                name="fruit-citrus"
                size={22}
                color={colors.green}
              />

              <Text style={[styles.brandText, { color: colors.forest }]}>
                PLAN-Z
              </Text>
            </View>

            <Text style={[styles.title, { color: colors.text }]}>
              Calendario
            </Text>

            <Text style={[styles.dateText, { color: colors.secondaryText }]}>
              {formatDate(today)}
            </Text>
          </View>
        </View>

        {/* calendario mensual */}
        <View
          style={[
            styles.calendarCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          {/* mes y controles */}
          <View style={styles.calendarHeader}>
            <Text style={[styles.monthTitle, { color: colors.text }]}>
              {monthTitle.charAt(0).toUpperCase() + monthTitle.slice(1)}
            </Text>

            <View style={styles.calendarControls}>
              <Pressable
                onPress={() => changeMonth(-1)}
                style={styles.controlButton}
              >
                <Ionicons name="chevron-back" size={21} color={colors.text} />
              </Pressable>

              <Pressable onPress={goToToday} style={styles.controlButton}>
                <Ionicons
                  name="today-outline"
                  size={22}
                  color={colors.forest}
                />
              </Pressable>

              <Pressable
                onPress={() => changeMonth(1)}
                style={styles.controlButton}
              >
                <Ionicons
                  name="chevron-forward"
                  size={21}
                  color={colors.text}
                />
              </Pressable>
            </View>
          </View>

          {/* nombres de los dias */}
          <View style={styles.weekHeader}>
            {DAYS.map((day, index) => (
              <View key={index} style={styles.weekHeaderCell}>
                <Text
                  style={[styles.weekDayText, { color: colors.secondaryText }]}
                >
                  {day}
                </Text>
              </View>
            ))}
          </View>

          {/* cuadricula de fechas */}
          <View style={styles.monthGrid}>
            {monthDays.map((date, index) => {
              if (!date) {
                return <View key={`empty-${index}`} style={styles.dayCell} />;
              }

              const selected = isSameDay(date, selectedDate);

              const isToday = isSameDay(date, today);
              const inWeek =
                dateKey(date) >= dateKey(dates[0]) &&
                dateKey(date) <= dateKey(dates[6]);

              return (
                <View key={date.toDateString()} style={styles.dayCell}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Seleccionar semana de ${formatDate(date)}`}
                    accessibilityState={{ selected }}
                    aria-selected={selected}
                    onPress={() => setSelectedDate(date)}
                    style={[
                      styles.dayButton,
                      inWeek && { backgroundColor: colors.background },
                      selected && {
                        backgroundColor: colors.forest,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayNumber,
                        {
                          color: selected ? "#FFFFFF" : colors.text,
                        },
                      ]}
                    >
                      {date.getDate()}
                    </Text>

                    <View
                      style={[
                        styles.todayDot,
                        {
                          backgroundColor: isToday
                            ? selected
                              ? "#FFFFFF"
                              : colors.forest
                            : "transparent",
                        },
                      ]}
                    />
                  </Pressable>
                </View>
              );
            })}
          </View>

        </View>

        <ActivitiesNotice />
        {ready && (
          <ConstancyCharts
            entries={chartEntries}
            dates={dates}
            month={selectedDate}
            today={todayKey}
            selectedDay={dateKey(selectedDate)}
            onSelect={setSelectedDate}
            onChangeWeek={(direction) =>
              setSelectedDate(
                (previous) =>
                  new Date(
                    previous.getFullYear(),
                    previous.getMonth(),
                    previous.getDate() + direction * 7,
                    12,
                  ),
              )
            }
          />
        )}
        {ready && (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showDetails }}
            onPress={() => setShowDetails(!showDetails)}
            style={{
              minHeight: 48,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Text style={{ color: colors.text, fontWeight: "600" }}>
              {showDetails
                ? "Ocultar detalle por lista"
                : "Ver detalle por lista"}
            </Text>
            <Ionicons
              name={showDetails ? "chevron-up" : "chevron-down"}
              size={20}
              color={colors.text}
            />
          </Pressable>
        )}
        {ready && showDetails && (
          <WeeklyConstancy
            entries={weekActivities}
            dates={dates}
            today={todayKey}
            onChangeWeek={(direction) => {
              setSelectedDate(
                (previous) =>
                  new Date(
                    previous.getFullYear(),
                    previous.getMonth(),
                    previous.getDate() + direction * 7,
                    12,
                  ),
              );
            }}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  screen: {
    flex: 1,
  },

  scroll: {
    flex: 1,
  },

  content: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 110,
    gap: 24,
  },

  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },

  headerText: {
    flex: 1,
    gap: 6,
  },

  brandText: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 2,
    marginBottom: 8,
  },

  title: {
    fontSize: 29,
    fontWeight: "bold",
  },

  dateText: {
    fontSize: 14,
    marginTop: 4,
  },

  subtitle: {
    fontSize: 14,
  },

  calendarCard: {
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    gap: 20,
  },

  calendarHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },

  monthTitle: {
    fontSize: 19,
    fontWeight: "bold",
    flexShrink: 1,
  },

  calendarControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },

  controlButton: {
    padding: 5,
  },

  weekHeader: {
    flexDirection: "row",
  },

  weekHeaderCell: {
    width: "14.285714%",
    alignItems: "center",
  },

  weekDayText: {
    fontSize: 13,
    fontWeight: "600",
  },

  monthGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: 7,
  },

  dayCell: {
    width: "14.285714%",
    alignItems: "center",
    justifyContent: "center",
  },

  dayButton: {
    width: 38,
    height: 43,
    borderRadius: 13,
    justifyContent: "center",
    alignItems: "center",
    gap: 3,
  },

  dayNumber: {
    fontSize: 15,
    fontWeight: "600",
  },

  todayDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },

});
