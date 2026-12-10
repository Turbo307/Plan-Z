import { useCallback } from "react";
import { useFocusEffect } from "expo-router";
import { useActivities } from "@/contexts/activities";
import { dateKey } from "@/utils/activity";
import { localDate, weekDates } from "@/utils/activity-progress";

export function useActivityWeek(selectedDay: string) {
  const { setRange, reload } = useActivities();
  useFocusEffect(useCallback(() => {
    const days = weekDates(localDate(selectedDay));
    setRange(dateKey(days[0]), dateKey(days[6]));
    reload();
  }, [selectedDay, setRange, reload]));
}
