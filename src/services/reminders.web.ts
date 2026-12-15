import type { PlannedReminder } from "@/utils/activity-reminders";
export type ReminderTap = { owner: string; activityId: string; date: string };
export const remindersSupported = false;
export const exactAlarmsSupported = false;
export async function exactAlarmPermissionStatus(_request = false) { return { allowed: true, canAskAgain: false }; }
export async function openExactAlarmSettings() {}
export async function scheduledReminderCount(_owner: string) { return 0; }
export function setReminderOwner(_owner: string | null) {}
export async function enqueueReminderOperation<T>(operation: () => Promise<T>) { return operation(); }
export async function reminderPermission(_request = false) { return false; }
export async function reminderPermissionStatus(_request = false) { return { allowed: false, canAskAgain: false }; }
export async function cancelReminders(_matches: (data: Record<string, unknown>) => boolean) {}
export async function reconcileReminders(_plan: PlannedReminder[], _isCurrent: () => boolean) {}
export function listenReminderTaps(_listener: (tap: ReminderTap) => void, _onError: () => void) { return () => {}; }
