import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren } from "react";

import { useSesion } from "@/contexts/sesion";
import { BASE_URL } from "@/services/api";
import { getActivitiesRepository } from "@/storage/activities";
import { activityAccountKey, type ActivitiesSnapshot } from "@/storage/activities-repository";
import { dateKey, type NewActivity, type SavedActivity } from "@/utils/activity";
import { occurrenceKey, type ActivityOccurrence } from "@/utils/activity-progress";
import { useLocalToday } from "@/hooks/use-local-today";

type ActivitiesContextValue = {
  activities: SavedActivity[];
  occurrences: ActivityOccurrence[];
  ready: boolean;
  refreshing: boolean;
  error: string | null;
  reload: () => void;
  addActivity: (activity: NewActivity) => Promise<void>;
  updateActivity: (activityId: string, activity: NewActivity) => Promise<void>;
  deleteActivity: (activityId: string) => Promise<void>;
  setActivityCompleted: (activityId: string, date: string, completed: boolean) => Promise<void>;
  pendingCompletions: ReadonlySet<string>;
  completionError: string | null;
};
const ActivitiesContext = createContext<ActivitiesContextValue | null>(null);

export function ActivitiesProvider({ children }: PropsWithChildren) {
  const { usuario, sesion } = useSesion();
  const owner = usuario && sesion && BASE_URL ? activityAccountKey(BASE_URL, usuario.id) : null;
  // Changing account remounts local state before any of the previous account's data can render.
  return <AccountActivitiesProvider key={owner ?? "signed-out"} owner={owner}>{children}</AccountActivitiesProvider>;
}

function AccountActivitiesProvider({ children, owner }: PropsWithChildren<{ owner: string | null }>) {
  const [snapshot, setSnapshot] = useState<ActivitiesSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const saving = useRef(false);
  const pending = useRef(new Set<string>());
  const [pendingCompletions, setPendingCompletions] = useState<ReadonlySet<string>>(new Set());
  const [completionError, setCompletionError] = useState<string | null>(null);
  const today = dateKey(useLocalToday());

  useEffect(() => {
    if (!owner) return;
    let active = true;
    getActivitiesRepository()
      .then((repository) => repository.load(owner))
      .then((next) => { if (active) { setSnapshot(next); setError(null); } })
      .catch(() => {
        if (active) setError("No se pudieron cargar tus actividades. Intenta de nuevo.");
      })
      .finally(() => {
        if (active) setRefreshing(false);
      });
    return () => { active = false; };
  }, [owner, attempt, today]);

  const reload = useCallback(() => {
    if (!owner) return;
    setRefreshing(true);
    setError(null);
    setAttempt((value) => value + 1);
  }, [owner]);

  async function addActivity(activity: NewActivity) {
    if (!owner || !snapshot || saving.current) throw new Error("Activities unavailable");
    saving.current = true;
    try {
      const repository = await getActivitiesRepository();
      setSnapshot(await repository.add(owner, activity));
    } finally { saving.current = false; }
  }

  async function setActivityCompleted(activityId: string, date: string, completed: boolean) {
    const key = occurrenceKey(activityId, date);
    if (!owner || !snapshot || pending.current.has(key)) return;
    pending.current.add(key);
    setPendingCompletions(new Set(pending.current));
    setCompletionError(null);
    try {
      const repository = await getActivitiesRepository();
      setSnapshot(await repository.setCompleted(owner, activityId, date, completed));
    } catch {
      setCompletionError("No se pudo guardar la palomita. Toca la casilla para intentar de nuevo.");
    } finally {
      pending.current.delete(key);
      setPendingCompletions(new Set(pending.current));
    }
  }

  async function updateActivity(activityId: string, activity: NewActivity) {
    if (!owner || !snapshot || saving.current) throw new Error("Activities unavailable");
    saving.current = true;
    try {
      const repository = await getActivitiesRepository();
      setSnapshot(await repository.update(owner, activityId, activity));
    } finally { saving.current = false; }
  }

  async function deleteActivity(activityId: string) {
    if (!owner || !snapshot || saving.current) throw new Error("Activities unavailable");
    saving.current = true;
    try {
      const repository = await getActivitiesRepository();
      setSnapshot(await repository.archive(owner, activityId));
    } finally { saving.current = false; }
  }

  return (
    <ActivitiesContext.Provider value={{
      activities: snapshot?.activities ?? [], occurrences: snapshot?.occurrences ?? [], ready: snapshot !== null, error,
      reload, refreshing, addActivity, updateActivity, deleteActivity,
      setActivityCompleted, pendingCompletions, completionError,
    }}>
      {children}
    </ActivitiesContext.Provider>
  );
}

export function useActivities() {
  const context = useContext(ActivitiesContext);
  if (!context) throw new Error("useActivities requiere ActivitiesProvider");
  return context;
}
