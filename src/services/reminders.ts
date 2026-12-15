import {
  REMINDER_KIND,
  type PlannedReminder,
} from "@/utils/activity-reminders";
import * as Notifications from "expo-notifications";
import { AndroidImportance, IosAuthorizationStatus } from "expo-notifications";
import { Platform } from "react-native";

export const remindersSupported = true;
export const exactAlarmsSupported = Platform.OS === "android" && Number(Platform.Version) >= 31;
const channelId = "activity-reminders";
export type ReminderTap = { owner: string; activityId: string; date: string };
let activeOwner: string | null = null;
let queue: Promise<unknown> = Promise.resolve();
// Ejecutar en serie las operaciones del sistema para que una sincronización tardía no recree un recordatorio cancelado
export function enqueueReminderOperation<T>(
  operation: () => Promise<T>,
): Promise<T> {
  const task = queue.then(operation);
  queue = task.catch(() => undefined);
  return task;
}
export function setReminderOwner(owner: string | null) {
  activeOwner = owner;
}

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const data = notification.request.content.data ?? {};
    const show = data.kind === REMINDER_KIND && data.owner === activeOwner;
    return {
      shouldShowBanner: show,
      shouldShowList: show,
      shouldPlaySound: show,
      shouldSetBadge: false,
    };
  },
});

export async function reminderPermissionStatus(request = false) {
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(channelId, {
      name: "Recordatorios de actividades",
      importance: AndroidImportance.HIGH,
      // omitir sound para usar el sonido predeterminado de Android, una cadena aquí indica un archivo personalizado incluido en la app.
    });
  }
  let permission = await Notifications.getPermissionsAsync();
  if (request && !permission.granted && permission.canAskAgain) {
    permission = await Notifications.requestPermissionsAsync();
  }
  return {
    allowed:
      permission.granted ||
      permission.ios?.status === IosAuthorizationStatus.PROVISIONAL,
    canAskAgain: permission.canAskAgain,
  };
}

export async function reminderPermission(request = false) {
  return (await reminderPermissionStatus(request)).allowed;
}

export async function exactAlarmPermissionStatus(request = false) {
  if (!exactAlarmsSupported) return { allowed: true, canAskAgain: false };
  const permission = request
    ? await Notifications.requestExactAlarmPermissionsAsync()
    : await Notifications.getExactAlarmPermissionsAsync();
  return { allowed: permission.granted, canAskAgain: permission.canAskAgain };
}

export async function openExactAlarmSettings() {
  if (exactAlarmsSupported) await Notifications.requestExactAlarmPermissionsAsync();
}

export async function scheduledReminderCount(owner: string) {
  return (await Notifications.getAllScheduledNotificationsAsync()).filter(
    (request) =>
      request.content.data?.kind === REMINDER_KIND &&
      request.content.data.owner === owner,
  ).length;
}

export async function cancelReminders(
  matches: (data: Record<string, unknown>) => boolean,
) {
  for (const request of await Notifications.getAllScheduledNotificationsAsync()) {
    const data = request.content.data ?? {};
    if (data.kind === REMINDER_KIND && matches(data))
      await Notifications.cancelScheduledNotificationAsync(request.identifier);
  }
  for (const notification of await Notifications.getPresentedNotificationsAsync()) {
    const data = notification.request.content.data ?? {};
    if (data.kind === REMINDER_KIND && matches(data))
      await Notifications.dismissNotificationAsync(
        notification.request.identifier,
      );
  }
}

export async function reconcileReminders(
  plan: PlannedReminder[],
  isCurrent: () => boolean,
) {
  const exact = await exactAlarmPermissionStatus().catch(() => ({ allowed: false }));
  // Recreate approximate alarms when access changes, even if date/text did not.
  const precision = Platform.OS === "android" ? (exact.allowed ? "exact" : "approximate") : "system";
  const signature = (entry: PlannedReminder) => JSON.stringify([entry.signature, precision]);
  const desired = new Map(plan.map((entry) => [entry.id, entry]));
  const existing = await Notifications.getAllScheduledNotificationsAsync();
  for (const request of existing) {
    if (!isCurrent()) return;
    if (request.content.data?.kind !== REMINDER_KIND) continue;
    const entry = desired.get(request.identifier);
    if (entry && request.content.data.signature === signature(entry))
      desired.delete(entry.id);
    else
      await Notifications.cancelScheduledNotificationAsync(request.identifier);
  }
  for (const entry of desired.values()) {
    if (!isCurrent()) return;
    if (entry.at <= Date.now()) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: entry.id,
      content: {
        title: entry.title,
        body: entry.body,
        sound: "default",
        data: {
          kind: REMINDER_KIND,
          owner: entry.owner,
          activityId: entry.activityId,
          date: entry.date,
          signature: signature(entry),
        },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(entry.at),
        channelId,
      },
    });
  }
}

export function listenReminderTaps(
  listener: (tap: ReminderTap) => void,
  onError: () => void,
) {
  let live = true;
  let consumed: string | null = null;
  const consume = (response: Notifications.NotificationResponse | null) => {
    if (
      !live ||
      !response ||
      response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER
    )
      return;
    const identifier = response.notification.request.identifier;
    if (identifier === consumed) return;
    const data = response.notification.request.content.data ?? {};
    if (
      data.kind === REMINDER_KIND &&
      typeof data.owner === "string" &&
      typeof data.activityId === "string" &&
      typeof data.date === "string"
    ) {
      consumed = identifier;
      listener({
        owner: data.owner,
        activityId: data.activityId,
        date: data.date,
      });
      Notifications.clearLastNotificationResponse();
    }
  };
  const subscription =
    Notifications.addNotificationResponseReceivedListener(consume);
  void Notifications.getLastNotificationResponseAsync()
    .then(consume)
    .catch(onError);
  return () => {
    live = false;
    subscription.remove();
  };
}
