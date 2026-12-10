import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren } from "react";
import { useSesion } from "./sesion";
import { useOnline } from "./online";
import { BASE_URL } from "@/services/api";
import { loadActivities, saveActivity, archiveActivity, completeActivity, type ActivitiesSnapshot } from "@/services/activities";
import { accountKey } from "@/utils/account";
import { dateKey, type NewActivity, type SavedActivity } from "@/utils/activity";
import { occurrenceKey, weekDates, type ActivityOccurrence } from "@/utils/activity-progress";
import { useLocalToday } from "@/hooks/use-local-today";

type ActivitiesContextValue = {
  activities: SavedActivity[]; occurrences: ActivityOccurrence[];
  ready: boolean; refreshing: boolean; error: string | null;
  reload: () => void; setRange: (start: string, end: string) => void;
  addActivity: (activity: NewActivity, id: string) => Promise<void>;
  updateActivity: (id: string, activity: NewActivity) => Promise<void>;
  deleteActivity: (id: string) => Promise<void>;
  setActivityCompleted: (id: string, date: string, completed: boolean) => Promise<void>;
  pendingCompletions: ReadonlySet<string>; completionError: string | null;
};
const ActivitiesContext = createContext<ActivitiesContextValue | null>(null);
export function ActivitiesProvider({ children }: PropsWithChildren) {
  const { usuario, sesion } = useSesion();
  const owner = usuario && sesion && BASE_URL ? accountKey(BASE_URL, usuario.id) : null;
  return <AccountActivitiesProvider key={owner ?? "signed-out"} owner={owner}>{children}</AccountActivitiesProvider>;
}
function AccountActivitiesProvider({ children, owner }: PropsWithChildren<{ owner: string | null }>) {
  const { available, revision } = useOnline();
  const today = dateKey(useLocalToday());
  const [range, setRangeValue] = useState(() => {
    const days = weekDates(new Date()); return { start: dateKey(days[0]), end: dateKey(days[6]) };
  });
  const [loaded, setLoaded] = useState<{ key: string; data: ActivitiesSnapshot } | null>(null);
  const [loadError, setLoadError] = useState<{ key: string; message: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [pendingCompletions, setPendingCompletions] = useState<ReadonlySet<string>>(new Set());
  const [completionError, setCompletionError] = useState<string | null>(null);
  const saving = useRef(false);
  const version = useRef(0);
  const mounted = useRef(true);
  const requestKey = JSON.stringify([owner, range.start, range.end, today, revision, attempt]);
  const dataKey = JSON.stringify([owner, range.start, range.end, today]);
  const snapshot = loaded?.key === dataKey ? loaded.data : null;
  const error = loadError?.key === requestKey ? loadError.message : null;
  const refreshing = !!owner && available && !snapshot && !error;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const reload = useCallback(() => {
    ++version.current; setAttempt((value) => value + 1);
  }, [setAttempt]);
  const setRange = useCallback((start: string, end: string) => {
    setRangeValue((previous) => previous.start === start && previous.end === end ? previous : { start, end });
  }, [setRangeValue]);
  useEffect(() => {
    if (!owner || !available) return;
    const controller = new AbortController();
    const current = ++version.current;
    loadActivities(range.start, range.end, controller.signal).then((data) => {
      if (mounted.current && current === version.current) setLoaded({ key: dataKey, data });
    }).catch((err: unknown) => {
      if (!controller.signal.aborted && mounted.current && current === version.current) {
        setLoadError({ key: requestKey, message: err instanceof Error ? err.message : "No se pudieron cargar tus actividades." });
      }
    });
    return () => { controller.abort(); };
  }, [owner, available, requestKey, dataKey, range.start, range.end]);
  async function mutate(action: () => Promise<unknown>) {
    if (!owner || !available || !snapshot || saving.current) throw new Error("Espera a que termine la operación actual.");
    saving.current = true;
    ++version.current;
    try { await action(); if (mounted.current) reload(); }
    finally { saving.current = false; }
  }
  async function setActivityCompleted(id: string, date: string, completed: boolean) {
    const key = occurrenceKey(id, date);
    setPendingCompletions(new Set([key])); setCompletionError(null);
    try { await mutate(() => completeActivity(id, date, completed)); }
    catch { if (mounted.current) setCompletionError("No se pudo guardar la palomita. Reintenta cuando haya conexión."); }
    finally { if (mounted.current) setPendingCompletions(new Set()); }
  }
  return <ActivitiesContext.Provider value={{
    activities: snapshot?.activities ?? [], occurrences: snapshot?.occurrences ?? [],
    ready: snapshot !== null && available, refreshing, error, reload, setRange,
    addActivity: (activity, id) => mutate(() => saveActivity(activity, id, false)),
    updateActivity: (id, activity) => mutate(() => saveActivity(activity, id, true, snapshot?.activities.find((entry) => entry.id === id)?.timezone)),
    deleteActivity: (id) => mutate(() => archiveActivity(id)),
    setActivityCompleted, pendingCompletions, completionError,
  }}>{children}</ActivitiesContext.Provider>;
}
export function useActivities() {
  const context = useContext(ActivitiesContext);
  if (!context) throw new Error("useActivities requiere ActivitiesProvider");
  return context;
}
