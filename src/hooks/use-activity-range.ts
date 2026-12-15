import { useCallback } from "react";
import { useFocusEffect } from "expo-router";
import { useActivities } from "@/contexts/activities";

export function useActivityRange(start: string, end: string) {
  const { setRange } = useActivities();
  useFocusEffect(useCallback(() => {
    setRange(start, end);
  }, [start, end, setRange]));
}
