import { dateKey } from "./activity";
import { summarizeOccurrences, type VisibleOccurrence } from "./activity-progress";

export function dailyConstancy(entries: VisibleOccurrence[], dates: Date[], today: string) {
  const byDate = new Map<string, VisibleOccurrence[]>();
  for (const entry of entries) {
    const rows = byDate.get(entry.date) ?? [];
    rows.push(entry); byDate.set(entry.date, rows);
  }
  return dates.map(date => {
    const key = dateKey(date);
    const summary = summarizeOccurrences(byDate.get(key) ?? [], today);
    const tracked = summary.completed + summary.missed + summary.pending;
    const future = key > today;
    const percentage = !future && tracked > 0 ? Math.round(summary.completed / tracked * 100) : null;
    const intensity = percentage === null || percentage === 0 ? 0 : Math.min(4, Math.ceil(percentage / 25));
    return { date: key, ...summary, tracked, future, percentage, intensity };
  });
}
export type DailyConstancy = ReturnType<typeof dailyConstancy>[number];
export function describeConstancy(day: DailyConstancy) {
  if (day.future) return day.tracked ? `${day.tracked} actividades programadas; fecha futura, sin evaluar` : "Fecha futura, sin evaluar";
  if (!day.tracked) return day.untracked ? "Sin seguimiento para esta fecha" : "Sin actividades; día de descanso";
  return `${day.completed} de ${day.tracked} realizadas · ${day.missed} no realizadas · ${day.pending} pendientes`;
}
