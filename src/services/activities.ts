import { authenticatedRequest } from "./api";
import { reportActivityChange } from "./activity-changes";
import { type NewActivity, type SavedActivity, RECURRENCES, REMINDERS } from "@/utils/activity";
import type { ActivityOccurrence } from "@/utils/activity-progress";

const frequencies = [null, "diaria", "semanal", "mensual", "anual"] as const;
const minutes = [null, 0, 5, 15, 30, 60] as const;
type ActivityDto = {
  id: string; titulo: string; fecha_inicio: string; hora_inicio: string;
  lista_nombre: SavedActivity["list"]; zona_horaria: string;
  recordatorio_minutos: typeof minutes[number];
  recurrencia: { frecuencia: typeof frequencies[number]; intervalo?: number; fecha_fin?: string | null } | null;
  tracking_start: string | null; effective_from: string | null;
};
type OccurrenceDto = {
  actividad: string; fecha: string; titulo: string; hora_inicio: string;
  lista_nombre: SavedActivity["list"]; completed_at: string | null; tracked: boolean;
};
export type ActivitiesSnapshot = { activities: SavedActivity[]; occurrences: ActivityOccurrence[] };

export function activityFromApi(row: ActivityDto): SavedActivity {
  return { id: row.id, title: row.titulo, date: row.fecha_inicio, time: row.hora_inicio.slice(0, 5),
    list: row.lista_nombre, timezone: row.zona_horaria,
    recurrence: RECURRENCES[Math.max(0, frequencies.indexOf(row.recurrencia?.frecuencia ?? null))],
    reminder: REMINDERS[Math.max(0, minutes.indexOf(row.recordatorio_minutos))],
    trackingStart: row.tracking_start ?? row.fecha_inicio, effectiveFrom: row.effective_from,
    recurrenceInterval: row.recurrencia?.intervalo ?? 1, recurrenceEnd: row.recurrencia?.fecha_fin ?? null };
}
export function occurrenceFromApi(row: OccurrenceDto): ActivityOccurrence {
  return { activityId: row.actividad, date: row.fecha, title: row.titulo, time: row.hora_inicio.slice(0, 5),
    list: row.lista_nombre, completedAt: row.completed_at ? Date.parse(row.completed_at) : null, tracked: row.tracked };
}
export async function loadActivities(start: string, end: string, signal?: AbortSignal): Promise<ActivitiesSnapshot> {
  const data = await authenticatedRequest<{ activities: ActivityDto[]; occurrences: OccurrenceDto[] }>(
    `/api/agenda/?desde=${start}&hasta=${end}`, { signal });
  return { activities: data.activities.map(activityFromApi), occurrences: data.occurrences.map(occurrenceFromApi) };
}
export async function loadActivity(id: string, signal?: AbortSignal) {
  return activityFromApi(await authenticatedRequest<ActivityDto>(`/api/actividades/${id}/`, { signal }));
}
export async function saveActivity(activity: NewActivity, id: string, editing: boolean, zone?: string) {
  const lists = await authenticatedRequest<{ id: string; nombre: string }[]>("/api/listas/");
  const list = lists.find((entry) => entry.nombre === activity.list);
  if (!list) throw new Error("La lista no está disponible en tu cuenta.");
  const frequency = frequencies[RECURRENCES.indexOf(activity.recurrence)];
  const saved = await authenticatedRequest<ActivityDto>(editing ? `/api/actividades/${id}/` : "/api/actividades/", {
    method: editing ? "PATCH" : "POST",
    body: JSON.stringify({ id, titulo: activity.title, fecha_inicio: activity.date, hora_inicio: activity.time,
      zona_horaria: zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
      lista: list.id, recordatorio_minutos: minutes[REMINDERS.indexOf(activity.reminder)],
      recurrencia: frequency ? { frecuencia: frequency, intervalo: 1, fecha_fin: null } : null }),
  });
  reportActivityChange({ id });
  return saved;
}
export async function archiveActivity(id: string) {
  await authenticatedRequest<void>(`/api/actividades/${id}/`, { method: "DELETE" });
  reportActivityChange({ id });
}
export async function completeActivity(id: string, date: string, completed: boolean) {
  const result = await authenticatedRequest(`/api/actividades/${id}/completar/`, {
    method: "PUT", body: JSON.stringify({ fecha: date, completada: completed }),
  });
  reportActivityChange({ id, date });
  return result;
}
