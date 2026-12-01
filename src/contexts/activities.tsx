import { createContext, useContext, useEffect, useRef, useState, type PropsWithChildren } from "react";

import { useSesion } from "@/contexts/sesion";
import { BASE_URL } from "@/services/api";
import { getActivitiesRepository } from "@/storage/activities";
import { activityAccountKey, type ActivitiesSnapshot } from "@/storage/activities-repository";
import type { SavedActivity } from "@/utils/activity";

type ActivitiesContextValue = {
  activities: SavedActivity[];
  ready: boolean;
  refreshing: boolean;
  error: string | null;
  reload: () => void;
  addActivity: (activity: Omit<SavedActivity, "id">) => Promise<void>;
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

  useEffect(() => {
    if (!owner) return;
    let active = true;
    getActivitiesRepository()
      .then((repository) => repository.load(owner))
      .then((next) => { if (active) setSnapshot(next); })
      .catch(() => {
        if (active) setError("No se pudieron cargar tus actividades. Intenta de nuevo.");
      })
      .finally(() => {
        if (active) setRefreshing(false);
      });
    return () => { active = false; };
  }, [owner, attempt]);

  function reload() {
    if (!owner || refreshing) return;
    setRefreshing(true);
    setError(null);
    setAttempt((value) => value + 1);
  }

  async function addActivity(activity: Omit<SavedActivity, "id">) {
    if (!owner || !snapshot || saving.current) throw new Error("Activities unavailable");
    saving.current = true;
    try {
      const repository = await getActivitiesRepository();
      setSnapshot(await repository.add(owner, activity));
    } finally { saving.current = false; }
  }

  return (
    <ActivitiesContext.Provider value={{
      activities: snapshot?.activities ?? [], ready: snapshot !== null, error,
      reload, refreshing, addActivity,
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
