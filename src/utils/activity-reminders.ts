import { REMINDERS, type SavedActivity } from "./activity";
import type { ActivityOccurrence } from "./activity-progress";

export const REMINDER_KIND = "plan-z-reminder-v1";
export const REMINDER_LIMIT = 60;
export type PlannedReminder = {
  id: string;
  owner: string;
  activityId: string;
  date: string;
  at: number;
  title: string;
  body: string;
  signature: string;
};

/** Interpretar la hora local de la actividad en su zona IANA, no en la del teléfono.
 * Omitir horas inexistentes por el horario de verano; usar el primer instante si la hora es ambigua*/
export function zonedTimestamp(
  date: string,
  time: string,
  timezone: string,
): number | null {
  const wall = Date.parse(`${date}T${time}:00Z`);
  if (!Number.isFinite(wall)) return null;
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const wallAt = (instant: number) => {
    const parts = Object.fromEntries(
      formatter.formatToParts(instant).map((p) => [p.type, p.value]),
    );
    return Date.UTC(
      +parts.year,
      +parts.month - 1,
      +parts.day,
      +parts.hour,
      +parts.minute,
      +parts.second,
    );
  };
  const candidates = [-86400000, 0, 86400000]
    .map((delta) => {
      const sample = wall + delta;
      return wall - (wallAt(sample) - sample);
    })
    .filter((instant) => wallAt(instant) === wall);
  return candidates.length ? Math.min(...candidates) : null;
}

export function planReminders(
  owner: string,
  activities: SavedActivity[],
  occurrences: ActivityOccurrence[],
  now: number,
): PlannedReminder[] {
  const byId = new Map(activities.map((activity) => [activity.id, activity]));
  const planned = new Map<string, PlannedReminder>();
  for (const occurrence of occurrences) {
    const activity = byId.get(occurrence.activityId);
    if (!activity || occurrence.completedAt !== null) continue;
    const minutes = [null, 0, 5, 15, 30, 60][
      REMINDERS.indexOf(activity.reminder)
    ];
    if (minutes == null) continue;
    const instant = zonedTimestamp(
      occurrence.date,
      occurrence.time,
      activity.timezone,
    );
    if (instant === null) continue;
    const at = instant - minutes * 60000;
    if (at <= now) continue;
    const id = JSON.stringify([
      REMINDER_KIND,
      owner,
      activity.id,
      occurrence.date,
    ]);
    const title = occurrence.title;
    const body =
      minutes === 0
        ? "Tu actividad comienza ahora."
        : `Tu actividad comienza en ${minutes} minutos.`;
    planned.set(id, {
      id,
      owner,
      activityId: activity.id,
      date: occurrence.date,
      at,
      title,
      body,
      signature: JSON.stringify([at, title, body]),
    });
  }
  return [...planned.values()]
    .sort((a, b) => a.at - b.at || a.id.localeCompare(b.id))
    .slice(0, REMINDER_LIMIT);
}

/** Incluir fechas adyacentes para zonas adelantadas o atrasadas respecto a UTC y avisos anteriores a medianoche. */
export function reminderRange(now: number) {
  return {
    start: new Date(now - 2 * 86400000).toISOString().slice(0, 10),
    end: new Date(now + 30 * 86400000).toISOString().slice(0, 10),
  };
}
