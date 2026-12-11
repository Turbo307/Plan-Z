import { useEffect, useState } from "react";
import { AppState } from "react-native";

import { dateKey } from "@/utils/activity";

/* Actualizar los días del calendario a medianoche y al regresar a la app. */
export function useLocalToday() {
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const refresh = () =>
      setToday((previous) => {
        const current = new Date();
        return dateKey(previous) === dateKey(current) ? previous : current;
      });
    const timer = setInterval(refresh, 30_000);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, []);
  return today;
}
