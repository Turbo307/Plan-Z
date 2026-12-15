import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { addMonths } from "@/utils/calendar";

export function useHomeCalendar() {
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [expanded, setExpanded] = useState(false);
  useFocusEffect(useCallback(() => {
    setSelectedDate(new Date());
    setExpanded(false);
  }, []));
  function navigate(direction: number) {
    setSelectedDate(previous => {
      if (expanded) return addMonths(previous, direction);
      const next = new Date(previous);
      next.setDate(next.getDate() + direction);
      return next;
    });
  }
  return { selectedDate, setSelectedDate, expanded, setExpanded, navigate };
}
