import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren } from "react";
import { useSesion } from "./sesion";
import { useOnline } from "./online";
import { useSync } from "./sync";
import { BASE_URL } from "@/services/api";
import { loadActivities, type ActivitiesSnapshot } from "@/services/activities";
import { archiveLocalActivity, cacheRemoteAgenda, completeLocalActivity, readLocalAgenda, saveLocalActivity, subscribeLocalData } from "@/services/local-repository";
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
  const { revision: syncRevision, retry } = useSync();
  const today = dateKey(useLocalToday());
  const [range, setRangeValue] = useState(() => {
    const days = weekDates(new Date()); return { start: dateKey(days[0]), end: dateKey(days[6]) };
  });
  const [loaded, setLoaded] = useState<Record<string, ActivitiesSnapshot>>({});
  const cachedRanges = useRef(new Map<string, { start: string; end: string }>());
  const downloadedRanges = useRef(new Map<string, string>());
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [pendingCompletions, setPendingCompletions] = useState<ReadonlySet<string>>(new Set());
  const [completionError, setCompletionError] = useState<string | null>(null);
  const saving = useRef(false);
  const mounted = useRef(true);
  const dataKey = JSON.stringify([owner, range.start, range.end, today]);
  const snapshot = loaded[dataKey] ?? null;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const reload = useCallback(() => { setRefreshing(available); setAttempt(value => value + 1); retry(); }, [available, retry, setAttempt, setRefreshing]);
  const setRange = useCallback((start: string, end: string) => {
    setRangeValue(previous => previous.start === start && previous.end === end ? previous : { start, end });
  }, [setRangeValue]);
  useEffect(() => {
    if (!owner) return;
    cachedRanges.current.set(dataKey, { start: range.start, end: range.end });
    // Bound memory while keeping the week/month of recently visited tabs ready.
    if (cachedRanges.current.size > 8) cachedRanges.current.delete(cachedRanges.current.keys().next().value!);
    let active = true;
    let readVersion = 0;
    const read = async () => {
      const current = ++readVersion;
      try {
        const snapshots = await Promise.all([...cachedRanges.current].map(async ([key, period]) =>
          [key, await readLocalAgenda(owner, period.start, period.end)] as const));
        if (active && current === readVersion) { setLoaded(Object.fromEntries(snapshots)); setError(null); }
      } catch { if (active) setError("No se pudieron leer tus actividades del dispositivo."); }
    };
    void read();
    const unsubscribe = subscribeLocalData(() => { void read(); });
    return () => { active = false; unsubscribe(); };
  }, [owner, dataKey, range.start, range.end, attempt]);
  useEffect(() => {
    if (!owner || !available) return;
    const downloadKey = JSON.stringify([today, revision, syncRevision, attempt]);
    if (downloadedRanges.current.get(dataKey) === downloadKey) return;
    const controller = new AbortController();
    void (async () => {
      const local = await readLocalAgenda(owner, range.start, range.end);
      if (controller.signal.aborted) return;
      const data = await loadActivities(range.start, range.end, controller.signal);
      if (!controller.signal.aborted) {
        await cacheRemoteAgenda(owner, range.start, range.end, data, local.version);
        if (!controller.signal.aborted) {
          downloadedRanges.current.set(dataKey, downloadKey);
          if (downloadedRanges.current.size > 8) downloadedRanges.current.delete(downloadedRanges.current.keys().next().value!);
        }
      }
    })().catch(() => {
      // Network failures never discard the local snapshot.
    }).finally(() => { if (!controller.signal.aborted) setRefreshing(false); });
    return () => { controller.abort(); setRefreshing(false); };
  }, [owner, available, revision, syncRevision, attempt, range.start, range.end, today, dataKey]);
  async function mutate(action: (owner: string) => Promise<void>) {
    if (!owner || !snapshot || saving.current) throw new Error("Espera a que termine la operación actual.");
    saving.current = true;
    try {
      await action(owner);
      const data = await readLocalAgenda(owner, range.start, range.end);
      if (mounted.current) setLoaded(previous => ({ ...previous, [dataKey]: data }));
    } finally { saving.current = false; }
  }
  async function setActivityCompleted(id: string, date: string, completed: boolean) {
    const key = occurrenceKey(id, date);
    setPendingCompletions(new Set([key])); setCompletionError(null);
    try { await mutate(account => completeLocalActivity(account, id, date, completed)); }
    catch { if (mounted.current) setCompletionError("No se pudo guardar la palomita en el dispositivo. Intenta de nuevo."); }
    finally { if (mounted.current) setPendingCompletions(new Set()); }
  }
  return <ActivitiesContext.Provider value={{
    activities: snapshot?.activities ?? [], occurrences: snapshot?.occurrences ?? [],
    ready: snapshot !== null, refreshing, error, reload, setRange,
    addActivity: (activity, id) => mutate(account => saveLocalActivity(account, id, activity, false)),
    updateActivity: (id, activity) => mutate(account => saveLocalActivity(account, id, activity, true)),
    deleteActivity: id => mutate(account => archiveLocalActivity(account, id)),
    setActivityCompleted, pendingCompletions, completionError,
  }}>{children}</ActivitiesContext.Provider>;
}
export function useActivities() {
  const context = useContext(ActivitiesContext);
  if (!context) throw new Error("useActivities requiere ActivitiesProvider");
  return context;
}
