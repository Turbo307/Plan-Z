import * as SecureStore from "expo-secure-store";

const KEY = "planz_notification_permission_denials";
export async function notificationPermissionDenials() {
  return Math.min(2, Math.max(0, Number(await SecureStore.getItemAsync(KEY)) || 0));
}
export async function saveNotificationPermissionDenials(count: number) {
  await SecureStore.setItemAsync(KEY, String(Math.min(2, count)));
}

const EXACT_KEY = "planz_exact_alarm_permission_denials";
export async function exactAlarmPermissionDenials() {
  return Math.min(2, Math.max(0, Number(await SecureStore.getItemAsync(EXACT_KEY)) || 0));
}
export async function saveExactAlarmPermissionDenials(count: number) {
  await SecureStore.setItemAsync(EXACT_KEY, String(Math.min(2, count)));
}
