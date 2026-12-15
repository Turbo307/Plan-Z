import type { SavedActivity } from "./activity";
import { dateKey } from "./activity";
import { localDate, occurrenceKey, type ActivityOccurrence } from "./activity-progress";

export function occursOn(activity: SavedActivity, day: string) {
  if (day < activity.date || (activity.effectiveFrom && day < activity.effectiveFrom)) return false;
  const anchor = localDate(activity.date);
  const date = localDate(day);
  const interval = Math.max(1, activity.recurrenceInterval ?? 1);
  if (activity.recurrenceEnd && day > activity.recurrenceEnd) return false;
  const days = Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) -
    Date.UTC(anchor.getFullYear(), anchor.getMonth(), anchor.getDate())) / 86400000);
  switch (activity.recurrence) {
    case "Diariamente": return days % interval === 0;
    case "Semanalmente": return days % (7 * interval) === 0;
    case "Mensualmente": return date.getDate() === anchor.getDate() &&
      ((date.getFullYear() - anchor.getFullYear()) * 12 + date.getMonth() - anchor.getMonth()) % interval === 0;
    case "Anualmente": return date.getDate() === anchor.getDate() && date.getMonth() === anchor.getMonth() &&
      (date.getFullYear() - anchor.getFullYear()) % interval === 0;
    default: return day === activity.date;
  }
}

export function projectOccurrences(activities: SavedActivity[], saved: ActivityOccurrence[], start: string, end: string) {
  const entries = new Map(saved.filter(row => row.date >= start && row.date <= end)
    .map(row => [occurrenceKey(row.activityId, row.date), row]));
  for (const day = localDate(start); dateKey(day) <= end; day.setDate(day.getDate() + 1)) {
    const date = dateKey(day);
    for (const activity of activities) {
      const key = occurrenceKey(activity.id, date);
      if (!entries.has(key) && occursOn(activity, date)) entries.set(key, {
        activityId: activity.id, date, title: activity.title, time: activity.time,
        list: activity.list, completedAt: null, tracked: date >= activity.trackingStart,
      });
    }
  }
  return [...entries.values()];
}
