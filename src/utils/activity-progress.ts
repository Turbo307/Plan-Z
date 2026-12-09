import { dateKey, occursOn, type SavedActivity } from "./activity";

export type ActivityOccurrence = {
  activityId: string;
  date: string;
  title: string;
  time: string;
  list: SavedActivity["list"];
  completedAt: number | null;
};

export type VisibleOccurrence = ActivityOccurrence & { tracked: boolean };
export type OccurrenceStatus = "completed" | "missed" | "pending" | "untracked";

/** Parse a local calendar day without UTC conversion (which can shift the day). */
export function localDate(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

export function weekDates(date: Date): Date[] {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
  return Array.from({ length: 7 }, (_, index) =>
    new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + index, 12));
}

export function occurrenceKey(activityId: string, date: string): string {
  return JSON.stringify([activityId, date]);
}

/** Historical rows take precedence over the current activity configuration. */
export function occurrencesForDates(
  activities: SavedActivity[],
  saved: ActivityOccurrence[],
  dates: Date[],
): VisibleOccurrence[] {
  const days = new Set(dates.map(dateKey));
  const entries = new Map<string, VisibleOccurrence>();
  for (const date of dates) {
    const key = dateKey(date);
    for (const activity of activities) {
      // After an edit, past schedules come exclusively from saved history.
      if (activity.effectiveFrom && key < activity.effectiveFrom) continue;
      if (!occursOn(activity, date)) continue;
      entries.set(occurrenceKey(activity.id, key), {
        activityId: activity.id, date: key, title: activity.title, time: activity.time,
        list: activity.list, completedAt: null, tracked: key >= activity.trackingStart,
      });
    }
  }
  for (const entry of saved) {
    if (days.has(entry.date)) {
      entries.set(occurrenceKey(entry.activityId, entry.date), { ...entry, tracked: true });
    }
  }
  return [...entries.values()].sort((a, b) =>
    a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.activityId.localeCompare(b.activityId));
}

export function occurrenceStatus(entry: VisibleOccurrence, today: string): OccurrenceStatus {
  if (!entry.tracked) return "untracked";
  if (entry.completedAt !== null) return "completed";
  return entry.date < today ? "missed" : "pending";
}

export function summarizeOccurrences(entries: VisibleOccurrence[], today: string) {
  const counts = { completed: 0, missed: 0, pending: 0, untracked: 0 };
  for (const entry of entries) counts[occurrenceStatus(entry, today)]++;
  const evaluated = counts.completed + counts.missed;
  return {
    ...counts, total: entries.length, evaluated,
    percentage: evaluated ? Math.round(counts.completed / evaluated * 100) : null,
  };
}
