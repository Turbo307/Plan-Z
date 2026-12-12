import NotificationPermissionDialog from "@/components/notification-permission-dialog";
import { useLocalToday } from "@/hooks/use-local-today";
import { loadActivities } from "@/services/activities";
import { subscribeActivityChanges } from "@/services/activity-changes";
import { BASE_URL } from "@/services/api";
import { notificationPermissionDenials } from "@/services/notification-permission-preferences";
import {
  cancelReminders,
  enqueueReminderOperation,
  listenReminderTaps,
  reconcileReminders,
  reminderPermission,
  reminderPermissionStatus,
  remindersSupported,
  scheduledReminderCount,
  setReminderOwner,
  type ReminderTap,
} from "@/services/reminders";
import { accountKey } from "@/utils/account";
import { dateKey } from "@/utils/activity";
import { planReminders, reminderRange } from "@/utils/activity-reminders";
import { router, useRootNavigationState } from "expo-router";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { AppState, Linking } from "react-native";
import { useOnline } from "./online";
import { useSesion } from "./sesion";

const RemindersContext = createContext({
  message: "",
  enable: async () => false,
});

export function RemindersProvider({ children }: PropsWithChildren) {
  const { usuario, sesion, cargando, error: sessionError } = useSesion();
  const { available, revision } = useOnline();
  const navigation = useRootNavigationState();
  const today = dateKey(useLocalToday());
  const owner =
    usuario && sesion && BASE_URL ? accountKey(BASE_URL, usuario.id) : null;
  const [attempt, setAttempt] = useState(0);
  const [message, setMessage] = useState("");
  const [permissionOwner, setPermissionOwner] = useState<string | null>(null);
  const [tap, setTap] = useState<ReminderTap | null>(null);
  const handledTap = useRef<ReminderTap | null>(null);
  const generation = useRef(0);
  const invalidate = useCallback(() => {
    ++generation.current;
  }, []);
  const refresh = useCallback(() => {
    ++generation.current;
    setAttempt((value) => value + 1);
  }, []);
  const failure = useCallback(
    () =>
      setMessage(
        "No se pudieron actualizar los recordatorios, reintenta desde Ajustes",
      ),
    [],
  );

  useEffect(() => {
    if (!remindersSupported) return;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    const unsubscribe = listenReminderTaps(setTap, failure);
    return () => {
      subscription.remove();
      unsubscribe();
    };
  }, [refresh, failure]);

  useEffect(() => {
    if (!remindersSupported || cargando || sessionError) return;
    setReminderOwner(owner);
    ++generation.current;
    // Mantener esto separado de la consulta de datos: cambiar de cuenta también limpia los avisos sin conexión
    void enqueueReminderOperation(() =>
      cancelReminders((data) => data.owner !== owner || owner === null),
    ).catch(failure);
    return () => {
      invalidate();
      setReminderOwner(null);
    };
  }, [owner, cargando, sessionError, failure, invalidate]);

  useEffect(
    () =>
      subscribeActivityChanges((change) => {
        ++generation.current;
        // Cancelar los avisos afectados aunque falle la siguiente actualización desde la API
        void enqueueReminderOperation(() =>
          cancelReminders(
            (data) =>
              data.owner === owner &&
              data.activityId === change.id &&
              (!change.date || data.date === change.date),
          ),
        ).catch(failure);
        refresh();
      }),
    [owner, refresh, failure],
  );

  useEffect(() => {
    if (!remindersSupported || !owner || cargando || sessionError || !available)
      return;
    const controller = new AbortController();
    const current = ++generation.current;
    const isCurrent = () =>
      !controller.signal.aborted && current === generation.current;
    async function sync() {
      const allowed = await reminderPermission();
      if (!isCurrent()) return;
      if (!allowed) {
        setMessage(
          "Las notificaciones están desactivadas. Tus actividades se guardan, pero no mostrarán avisos.",
        );
        return;
      }
      const { start, end } = reminderRange(Date.now());
      const snapshot = await loadActivities(start, end, controller.signal);
      if (!isCurrent()) return;
      const plan = planReminders(
        owner!,
        snapshot.activities,
        snapshot.occurrences,
        Date.now(),
      );
      const count = await enqueueReminderOperation(async () => {
        if (!isCurrent()) return 0;
        await reconcileReminders(plan, isCurrent);
        return scheduledReminderCount(owner!);
      });
      if (isCurrent())
        setMessage(
          `El teléfono tiene ${count} avisos programados. Se renuevan al abrir la app; hasta 30 días o 60 avisos.`,
        );
    }
    void sync().catch((error) => {
      if (isCurrent())
        setMessage(
          `No se pudieron programar los recordatorios: ${error instanceof Error ? error.message : String(error)}`,
        );
    });
    return () => {
      controller.abort();
    };
  }, [
    owner,
    cargando,
    sessionError,
    available,
    revision,
    today,
    attempt,
    failure,
  ]);

  useEffect(() => {
    if (
      !tap ||
      handledTap.current === tap ||
      cargando ||
      sessionError ||
      !navigation?.key
    )
      return;
    if (!owner || tap.owner !== owner) {
      handledTap.current = tap;
      return;
    }
    if (!available) return;
    handledTap.current = tap;
    router.push({
      pathname: "/nueva-actividad",
      params: { activityId: tap.activityId, date: tap.date },
    });
  }, [tap, owner, cargando, sessionError, navigation?.key, available]);

  const enable = useCallback(async () => {
    if (!remindersSupported) return false;
    try {
      const allowed = await reminderPermission();
      if (!allowed && (await notificationPermissionDenials()) < 2) {
        const status = await reminderPermissionStatus();
        if (status.canAskAgain) setPermissionOwner(owner);
      }
      refresh();
      return allowed;
    } catch {
      failure();
      return false;
    }
  }, [refresh, failure, owner]);

  const permissionGranted = useCallback(() => {
    setPermissionOwner(null);
    refresh();
  }, [refresh]);

  return (
    <RemindersContext.Provider
      value={{
        message: remindersSupported
          ? message
          : "Los recordatorios locales están disponibles en Android e iOS.",
        enable,
      }}
    >
      {children}
      {!!owner && permissionOwner === owner && (
        <NotificationPermissionDialog
          key={owner}
          onClose={() => setPermissionOwner(null)}
          onGranted={permissionGranted}
        />
      )}
    </RemindersContext.Provider>
  );
}

export function useReminders() {
  return useContext(RemindersContext);
}
export async function openReminderSettings() {
  await Linking.openSettings();
}
