import ActivitiesNotice from "@/components/activities-notice";
import ActivityCompletion from "@/components/activity-completion";
import ActivityEditTarget from "@/components/activity-edit-target";
import { useActivities } from "@/contexts/activities";
import { useAppTheme } from "@/contexts/app-theme";
import {
  FLOATING_ACTION,
  useFloatingActions,
} from "@/contexts/floating-actions";
import { useSesion } from "@/contexts/sesion";
import { useActivityRange } from "@/hooks/use-activity-range";
import CalendarGrid from "@/components/calendar-grid";
import { monthRange } from "@/utils/calendar";
import { useHomeCalendar } from "@/hooks/use-home-calendar";
import { useLocalToday } from "@/hooks/use-local-today";
import { dateKey } from "@/utils/activity";
import {
  occurrencesForDates,
  summarizeOccurrences,
  type VisibleOccurrence,
} from "@/utils/activity-progress";
import { selectionTick, softTick, warningFeedback } from "@/utils/haptics";
import { formatTime } from "@/utils/time";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useMemo } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import ConnectionCloud from "@/components/connection-cloud";

type Activity = {
  id: number | string;
  title: string;
  start: string;
  category: string;
  color: string;
  completed: boolean;
  occurrence: VisibleOccurrence;
};

const DAYS = ["L", "M", "X", "J", "V", "S", "D"];

// compara fechas sin la hora
function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

// genera la semana de lunes a domingo
function getWeek(date: Date) {
  const start = new Date(date);

  const day = start.getDay();

  // ajusta el inicio de semana al lunes
  const difference = (day + 6) % 7;

  start.setDate(start.getDate() - difference);
  start.setHours(12, 0, 0, 0);

  return DAYS.map((name, index) => {
    const current = new Date(start);

    current.setDate(start.getDate() + index);

    return {
      name,
      date: current,
    };
  });
}

// formatear fechas en espanol
function formatDate(date: Date): string {
  return date.toLocaleDateString("es-MX", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export default function HomeScreen() {
  const { darkMode, colors } = useAppTheme();
  const { right: floatingRight } = useFloatingActions();
  const {
    activities: savedActivities,
    occurrences,
    refreshing,
    reload,
  } = useActivities();
  const { usuario } = useSesion();

  // fecha actual del dispositivo
  const today = useLocalToday();
  const todayKey = dateKey(today);

  // dia seleccionado
  const { selectedDate, setSelectedDate, expanded, setExpanded, navigate } = useHomeCalendar();

  // semana del dia seleccionado
  const week = getWeek(selectedDate);
  const range = expanded ? monthRange(selectedDate)
    : { start: dateKey(week[0].date), end: dateKey(week[6].date) };
  useActivityRange(range.start, range.end);


  const dayOccurrences = useMemo(
    () => occurrencesForDates(savedActivities, occurrences, [selectedDate]),
    [savedActivities, occurrences, selectedDate],
  );
  const visibleActivities: Activity[] = dayOccurrences
    .map((entry) => ({
      id: entry.activityId,
      title: entry.title,
      start: entry.time,
      category: entry.list,
      color: entry.completedAt !== null ? colors.forest : colors.wood,
      completed: entry.completedAt !== null,
      occurrence: entry,
    }))
    .sort((a, b) => a.start.localeCompare(b.start));

  const completed = visibleActivities.filter(
    (activity) => activity.completed,
  ).length;

  const daySummary = summarizeOccurrences(dayOccurrences, todayKey);
  const pastDay = dateKey(selectedDate) < todayKey;
  const untrackedDay =
    daySummary.untracked > 0 &&
    daySummary.evaluated === 0 &&
    daySummary.pending === 0;
  const remainingCount = untrackedDay
    ? daySummary.untracked
    : pastDay
      ? daySummary.missed
      : daySummary.pending;
  const remainingLabel = untrackedDay
    ? "Sin seguimiento"
    : pastDay
      ? "No realizadas"
      : "Pendientes";

  const monthLabel = selectedDate.toLocaleDateString("es-MX", {
    month: "long",
    ...(expanded ? { year: "numeric" as const } : {}),
    year: "numeric",
  });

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

            <Text style={[styles.greeting, { color: colors.text }]}>
              {usuario?.username ? `Hola, ${usuario.username}` : "Hola"}
            </Text>

            <Text style={[styles.dateText, { color: colors.secondaryText }]}>
              {formatDate(today)}
            </Text>
          </View>
          <ConnectionCloud />
        </View>

        <ActivitiesNotice />

        {/* calendario semanal */}
        <View
          style={[
            styles.calendarCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <View style={styles.calendarHeader}>
            <Text style={[styles.monthTitle, { color: colors.text }]}>
              {monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1)}
            </Text>

            <View style={styles.calendarControls}>
              <Pressable
                onPress={() => navigate(-1)}
                accessibilityRole="button" accessibilityLabel={expanded ? "Mes anterior" : "Día anterior"}
                style={styles.calendarControl}
              >
                <Ionicons name="chevron-back" size={20} color={colors.text} />
              </Pressable>

              <Pressable onPress={() => setExpanded(value => !value)}
                accessibilityRole="button" accessibilityLabel={expanded ? "Contraer calendario" : "Expandir calendario"}
                accessibilityState={{ expanded }} style={styles.calendarControl}>
                <Ionicons
                  name="today-outline"
                  size={22}
                  color={colors.forest}
                />
              </Pressable>

              <Pressable
                onPress={() => navigate(1)}
                accessibilityRole="button" accessibilityLabel={expanded ? "Mes siguiente" : "Día siguiente"}
                style={styles.calendarControl}
              >
                <Ionicons
                  name="chevron-forward"
                  size={20}
                  color={colors.text}
                />
              </Pressable>
            </View>
          </View>

          {expanded ? <CalendarGrid month={selectedDate} selectedDay={dateKey(selectedDate)} today={todayKey}
            onSelect={date => { softTick(); setSelectedDate(date); }} /> : <View style={styles.weekRow}>
            {week.map((item) => {
              const selected = isSameDay(item.date, selectedDate);

              const isToday = isSameDay(item.date, today);

              return (
                <Pressable
                  key={item.date.toDateString()}
                  onPress={() => {
                    if (!selected) softTick();
                    setSelectedDate(item.date);
                  }}
                  style={[
                    styles.dayItem,
                    selected && {
                      backgroundColor: colors.forest,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.dayName,
                      {
                        color: selected ? "#FFFFFF" : colors.secondaryText,
                      },
                    ]}
                  >
                    {item.name}
                  </Text>

                  <Text
                    style={[
                      styles.dayNumber,
                      {
                        color: selected ? "#FFFFFF" : colors.text,
                      },
                    ]}
                  >
                    {item.date.getDate()}
                  </Text>

                  <View
                    style={[
                      styles.dayDot,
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
              );
            })}
          </View>}
        </View>

        {/* resumen de actividades */}
        <View style={styles.summaryRow}>
          <View
            style={[
              styles.summaryItem,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            <View style={styles.summaryValue}>
              <Ionicons
                name="clipboard-outline"
                size={24}
                color={colors.forest}
              />
              <Text style={[styles.summaryNumber, { color: colors.text }]}>
                {visibleActivities.length}
              </Text>
            </View>

            <Text
              style={[styles.summaryLabel, { color: colors.secondaryText }]}
            >
              Actividades
            </Text>
          </View>

          <View
            style={[
              styles.summaryItem,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            <View style={styles.summaryValue}>
              <Ionicons
                name="checkmark-circle-outline"
                size={24}
                color={colors.forest}
              />
              <Text style={[styles.summaryNumber, { color: colors.text }]}>
                {completed}
              </Text>
            </View>

            <Text
              style={[styles.summaryLabel, { color: colors.secondaryText }]}
            >
              Completadas
            </Text>
          </View>

          <View
            style={[
              styles.summaryItem,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            <View style={styles.summaryValue}>
              <Ionicons name="time-outline" size={24} color={colors.wood} />
              <Text style={[styles.summaryNumber, { color: colors.text }]}>
                {remainingCount}
              </Text>
            </View>

            <Text
              style={[styles.summaryLabel, { color: colors.secondaryText }]}
            >
              {remainingLabel}
            </Text>
          </View>
        </View>

        {/* encabezado de actividades */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Actividades
          </Text>
        </View>

        {/* lista de actividades */}
        <View style={styles.activitiesList}>
          {visibleActivities.length === 0 ? (
            <View
              style={[
                styles.emptyCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={[styles.emptyText, { color: colors.secondaryText }]}>
                No tienes actividades registradas para el dia seleccionado :c
              </Text>
            </View>
          ) : (
            visibleActivities.map((activity) => (
              <View
                key={activity.id}
                style={[
                  styles.activityCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}
              >
                <ActivityEditTarget
                  activityId={activity.occurrence.activityId}
                  title={activity.title}
                  style={styles.activityBody}
                >
                  <View
                    style={[
                      styles.activityAccent,
                      {
                        backgroundColor: activity.color,
                      },
                    ]}
                  />

                  <View style={styles.activityTime}>
                    <Text style={[styles.startTime, { color: colors.text }]}>
                      {formatTime(activity.start)}
                    </Text>

                    <Text
                      style={[
                        styles.activityCategory,
                        {
                          color: colors.secondaryText,
                        },
                      ]}
                    >
                      {activity.category}
                    </Text>
                  </View>

                  <View style={styles.activityInfo}>
                    {/* Recrear el texto nativo cuando su decoración cambia. */}
                    <Text
                      key={activity.completed ? "completed" : "pending"}
                      style={[
                        styles.activityTitle,
                        {
                          color: colors.text,
                        },
                        activity.completed && styles.completedActivityTitle,
                      ]}
                      numberOfLines={6}
                    >
                      {activity.title}
                    </Text>
                  </View>
                </ActivityEditTarget>
                <ActivityCompletion
                  entry={activity.occurrence}
                  today={todayKey}
                />
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* boton flotante */}
      <Pressable
        style={[
          styles.floatingButton,
          {
            right: floatingRight,
            backgroundColor: pastDay ? "#808080" : colors.forest,
          },
        ]}
        accessibilityRole="button"
        accessibilityLabel="Nueva actividad"
        accessibilityState={{ disabled: pastDay }}
        accessibilityHint={
          pastDay
            ? "Solo puedes crear actividades desde hoy."
            : "Crear una actividad para el día seleccionado."
        }
        onPress={() => {
          if (pastDay) {
            warningFeedback();
            return;
          }
          selectionTick();
          router.push({
            pathname: "/nueva-actividad",
            params: { date: dateKey(selectedDate) },
          });
        }}
      >
        <Ionicons name="add" size={32} color="#FFFFFF" />
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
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

  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 8,
  },

  brandText: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 2,
  },

  greeting: {
    fontSize: 29,
    fontWeight: "bold",
  },

  dateText: {
    fontSize: 14,
  },

  calendarCard: {
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    gap: 18,
  },

  calendarHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  calendarControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  calendarControl: {
    padding: 5,
  },

  monthTitle: {
    fontSize: 19,
    fontWeight: "bold",
    textTransform: "capitalize",
  },

  weekRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },

  dayItem: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 9,
    borderRadius: 14,
    gap: 8,
  },

  dayName: {
    fontSize: 12,
    fontWeight: "600",
  },

  dayNumber: {
    fontSize: 15,
    fontWeight: "bold",
  },

  dayDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },

  summaryRow: {
    flexDirection: "row",
    gap: 10,
  },

  summaryItem: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 1,
    paddingHorizontal: 8,
    alignItems: "center",
    gap: 5,
  },

  summaryValue: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },

  summaryNumber: {
    fontSize: 15,
    fontWeight: "bold",
  },

  summaryLabel: {
    fontSize: 10,
    textAlign: "center",
  },

  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },

  sectionTitle: {
    fontSize: 20,
    fontWeight: "bold",
  },

  sectionDate: {
    fontSize: 12,
    textTransform: "capitalize",
  },

  activitiesList: {
    gap: 10,
  },

  emptyCard: {
    borderWidth: 1,
    borderRadius: 15,
    padding: 24,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },

  emptyText: {
    fontSize: 14,
    textAlign: "center",
  },

  activityCard: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 15,
    minHeight: 76,
    overflow: "hidden",
    gap: 10,
    paddingRight: 12,
  },

  activityAccent: {
    width: 6,
    alignSelf: "stretch",
  },
  activityBody: {
    flex: 1,
    minWidth: 0,
    minHeight: 76,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  activityTime: {
    width: 72,
    gap: 6,
  },

  startTime: {
    fontSize: 13,
    fontWeight: "bold",
  },

  activityCategory: {
    fontSize: 11,
  },

  activityInfo: {
    flex: 1,
    gap: 5,
  },

  activityTitle: {
    fontSize: 14,
    fontWeight: "bold",
  },

  completedActivityTitle: {
    textDecorationLine: "line-through",
  },

  activityDuration: {
    fontSize: 11,
  },

  floatingButton: {
    position: "absolute",
    bottom: FLOATING_ACTION.gap,
    width: FLOATING_ACTION.size,
    height: FLOATING_ACTION.size,
    borderRadius: FLOATING_ACTION.size / 2,
    justifyContent: "center",
    alignItems: "center",
    elevation: 5,
  },
});
