import type { SQLiteDatabase } from "expo-sqlite";
import { randomUUID } from "expo-crypto";
import { dateKey, todayInZone, type NewActivity, type SavedActivity } from "@/utils/activity";
import type { ActivityOccurrence } from "@/utils/activity-progress";
import { projectOccurrences } from "@/utils/local-agenda";
import type { BoardNote } from "@/utils/board";
import type { ActivitiesSnapshot } from "./activities";
import type { BoardSnapshot } from "./board";
import { boardsIn, isBoardOperation, withBoards } from "@/utils/board-collection";
import { localTransaction, readDocument, writeDocument } from "./local-database";
import { reportActivityChange } from "./activity-changes";

export type SyncOperation = {
  id: string; kind: "create" | "update" | "archive" | "complete" | "board" | "board_create" | "board_rename" | "board_delete";
  boardId?: string; name?: string;
  day: string; activityId?: string; activity?: SavedActivity;
  date?: string; completed?: boolean; before?: BoardNote[]; notes?: BoardNote[];
};
export type LocalAgenda = ActivitiesSnapshot & { initialized: boolean; version: number };
const listeners = new Set<() => void>();
const pendingListeners = new Set<() => void>();
export function subscribePendingChanges(listener: () => void) {
  pendingListeners.add(listener);
  return () => { pendingListeners.delete(listener); };
}
function pendingChanged() { pendingListeners.forEach(listener => listener()); }
export function subscribeLocalData(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function notifyLocalData() { listeners.forEach(listener => listener()); }

async function activityRows(db: SQLiteDatabase, owner: string) {
  const rows = await db.getAllAsync<{ data: string }>("SELECT data FROM activities WHERE owner=?", owner);
  return rows.map(row => JSON.parse(row.data) as SavedActivity);
}
async function occurrenceRows(db: SQLiteDatabase, owner: string, start: string, end: string) {
  const rows = await db.getAllAsync<{ data: string }>("SELECT data FROM occurrences WHERE owner=? AND date>=? AND date<=?", owner, start, end);
  return rows.map(row => JSON.parse(row.data) as ActivityOccurrence);
}
async function putOccurrences(db: SQLiteDatabase, owner: string, rows: ActivityOccurrence[]) {
  for (const row of rows) await db.runAsync(
    "INSERT OR REPLACE INTO occurrences(owner,activity_id,date,data) VALUES (?,?,?,?)", owner, row.activityId, row.date, JSON.stringify(row));
}
async function bump(db: SQLiteDatabase, owner: string) {
  const version = await readDocument<number>(db, owner, "agenda-version") ?? 0;
  await writeDocument(db, owner, "agenda-version", version + 1);
}
async function enqueue(db: SQLiteDatabase, owner: string, operation: SyncOperation) {
  await db.runAsync("INSERT INTO sync_outbox(owner,id,data) VALUES (?,?,?)", owner, operation.id, JSON.stringify(operation));
}

export function readLocalAgenda(owner: string, start: string, end: string): Promise<LocalAgenda> {
  return localTransaction(async db => {
    const activities = await activityRows(db, owner);
    const activeIds = new Set(activities.map(row => row.id));
    const today = dateKey(new Date());
    const saved = (await occurrenceRows(db, owner, start, end)).filter(row => row.date < today || row.completedAt !== null || activeIds.has(row.activityId));
    const occurrences = projectOccurrences(activities, saved, start, end);
    // Persist elapsed snapshots, including dates visited while offline.
    await putOccurrences(db, owner, occurrences.filter(row => row.tracked && row.date <= dateKey(new Date())));
    return { activities, occurrences,
      initialized: await readDocument<boolean>(db, owner, "agenda-initialized") ?? false,
      version: await readDocument<number>(db, owner, "agenda-version") ?? 0 };
  });
}

export async function saveLocalActivity(owner: string, id: string, input: NewActivity, editing: boolean) {
  await localTransaction(async db => {
    const activities = await activityRows(db, owner);
    const old = activities.find(row => row.id === id);
    const timezone = old?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
    const day = todayInZone(timezone);
    if (editing && !old) throw new Error("La actividad no está disponible en este dispositivo.");
    if (!editing && old) {
      const fields = ["title", "date", "time", "list", "reminder", "recurrence"] as const;
      if (fields.every(field => old[field] === input[field])) return;
      throw new Error("El identificador ya pertenece a otra actividad.");
    }
    if (old) await preserveHistory(db, owner, old, day);
    const activity: SavedActivity = { ...input, id,
      recurrenceInterval: 1, recurrenceEnd: null,
      timezone,
      trackingStart: old && old.trackingStart < (input.date > day ? input.date : day)
        ? old.trackingStart : (input.date > day ? input.date : day),
      effectiveFrom: editing ? day : null };
    await db.runAsync("INSERT OR REPLACE INTO activities(owner,id,data) VALUES (?,?,?)", owner, id, JSON.stringify(activity));
    await enqueue(db, owner, { id: randomUUID(), kind: editing ? "update" : "create", day, activityId: id, activity });
    await bump(db, owner);
  });
  notifyLocalData(); pendingChanged(); reportActivityChange({ id });
}

// Freeze the old schedule before an edit/archive. Completed history always wins.
async function preserveHistory(db: SQLiteDatabase, owner: string, activity: SavedActivity, day: string) {
  const start = activity.effectiveFrom ?? activity.trackingStart;
  const rows = await occurrenceRows(db, owner, start, day);
  const projected = projectOccurrences([activity], rows.filter(row => row.activityId === activity.id), start, day);
  await putOccurrences(db, owner, projected.filter(row => row.date < day && row.tracked));
  const future = await db.getAllAsync<{ date: string; data: string }>(
    "SELECT date,data FROM occurrences WHERE owner=? AND activity_id=? AND date>=?", owner, activity.id, day);
  for (const row of future) if ((JSON.parse(row.data) as ActivityOccurrence).completedAt === null)
    await db.runAsync("DELETE FROM occurrences WHERE owner=? AND activity_id=? AND date=?", owner, activity.id, row.date);
}

export async function archiveLocalActivity(owner: string, id: string) {
  await localTransaction(async db => {
    const activity = (await activityRows(db, owner)).find(row => row.id === id);
    if (!activity) throw new Error("La actividad ya no está disponible.");
    const day = todayInZone(activity.timezone);
    await preserveHistory(db, owner, activity, day);
    await db.runAsync("DELETE FROM activities WHERE owner=? AND id=?", owner, id);
    await enqueue(db, owner, { id: randomUUID(), kind: "archive", day, activityId: id });
    await bump(db, owner);
  });
  notifyLocalData(); pendingChanged(); reportActivityChange({ id });
}

export async function completeLocalActivity(owner: string, id: string, date: string, completed: boolean) {
  await localTransaction(async db => {
    const activities = await activityRows(db, owner);
    const activity = activities.find(row => row.id === id);
    if (!activity || date > todayInZone(activity.timezone)) throw new Error("No se puede completar esta fecha.");
    const saved = await occurrenceRows(db, owner, date, date);
    const entry = projectOccurrences(activities, saved, date, date).find(row => row.activityId === id);
    if (!entry?.tracked) throw new Error("La fecha no tiene seguimiento.");
    await putOccurrences(db, owner, [{ ...entry, completedAt: completed ? entry.completedAt ?? Date.now() : null }]);
    await enqueue(db, owner, { id: randomUUID(), kind: "complete", day: todayInZone(activity.timezone), activityId: id, date, completed });
    await bump(db, owner);
  });
  notifyLocalData(); pendingChanged(); reportActivityChange({ id, date });
}

export function pendingOperations(owner: string) {
  return localTransaction(async db => (await db.getAllAsync<{ data: string }>(
    "SELECT data FROM sync_outbox WHERE owner=? ORDER BY sequence", owner)).map(row => JSON.parse(row.data) as SyncOperation));
}

export async function acknowledgeOperation(owner: string, operation: SyncOperation, board?: BoardSnapshot) {
  await localTransaction(async db => {
    await db.runAsync("DELETE FROM sync_outbox WHERE owner=? AND id=?", owner, operation.id);
    if (!isBoardOperation(operation)) await bump(db, owner);
    const remaining = await db.getFirstAsync("SELECT id FROM sync_outbox WHERE owner=?", owner);
    if (!remaining) await writeDocument(db, owner, "sync-error", null);
    if (isBoardOperation(operation) && board) {
      const next = await db.getAllAsync<{ data: string }>("SELECT data FROM sync_outbox WHERE owner=?", owner);
      const current = await readDocument<BoardSnapshot>(db, owner, "board");
      if ((!current || current.revision <= board.revision) && !next.some(row => isBoardOperation(JSON.parse(row.data) as SyncOperation)))
        await writeDocument(db, owner, "board", board);
    }
  });
  notifyLocalData();
}

export async function cacheRemoteAgenda(owner: string, start: string, end: string, snapshot: ActivitiesSnapshot, version: number) {
  await localTransaction(async db => {
    if ((await readDocument<number>(db, owner, "agenda-version") ?? 0) !== version) return;
    const pending = await db.getAllAsync<{ data: string }>("SELECT data FROM sync_outbox WHERE owner=?", owner);
    if (pending.some(row => !isBoardOperation(JSON.parse(row.data) as SyncOperation))) return;
    await db.runAsync("DELETE FROM activities WHERE owner=?", owner);
    for (const row of snapshot.activities) await db.runAsync("INSERT INTO activities(owner,id,data) VALUES (?,?,?)", owner, row.id, JSON.stringify(row));
    // Cached projections from other weeks must follow the new schedule too.
    const future = await db.getAllAsync<{ activity_id: string; date: string; data: string }>(
      "SELECT activity_id,date,data FROM occurrences WHERE owner=? AND date>=?", owner, dateKey(new Date()));
    for (const row of future) if ((JSON.parse(row.data) as ActivityOccurrence).completedAt === null)
      await db.runAsync("DELETE FROM occurrences WHERE owner=? AND activity_id=? AND date=?", owner, row.activity_id, row.date);
    await db.runAsync("DELETE FROM occurrences WHERE owner=? AND date>=? AND date<=?", owner, start, end);
    await putOccurrences(db, owner, snapshot.occurrences);
    await writeDocument(db, owner, "agenda-initialized", true);
    await bump(db, owner);
  });
  notifyLocalData();
}

export function readLocalBoard(owner: string) {
  return localTransaction(db => readDocument<BoardSnapshot>(db, owner, "board"));
}
export async function updateLocalBoard(owner: string, transform: (notes: BoardNote[]) => BoardNote[], boardId = "general") {
  await localTransaction(async db => {
    const before = await readDocument<BoardSnapshot>(db, owner, "board") ?? { revision: 0, notes: [] };
    const boards = boardsIn(before);
    const target = boards.find(board => board.id === boardId);
    if (!target) throw new Error("El tablero ya no está disponible.");
    const notes = transform(target.notes);
    if (notes === target.notes) return;
    await writeDocument(db, owner, "board", withBoards(before, boards.map(board => board.id === boardId ? { ...board, notes } : board)));
    await enqueue(db, owner, { id: randomUUID(), kind: "board", boardId, day: dateKey(new Date()), before: target.notes, notes });
  });
  notifyLocalData();
  pendingChanged();
}
export async function cacheRemoteBoard(owner: string, board: BoardSnapshot) {
  await localTransaction(async db => {
    const current = await readDocument<BoardSnapshot>(db, owner, "board");
    if (current && current.revision > board.revision) return;
    const pending = await db.getAllAsync<{ data: string }>("SELECT data FROM sync_outbox WHERE owner=?", owner);
    if (!pending.some(row => isBoardOperation(JSON.parse(row.data) as SyncOperation))) await writeDocument(db, owner, "board", board);
  });
  notifyLocalData();
}

export async function changeLocalBoard(owner: string, kind: "board_create" | "board_rename" | "board_delete", boardId: string, name?: string) {
  const cleanName = name?.trim();
  if (kind !== "board_delete" && (!cleanName || cleanName.length > 80)) throw new Error("Escribe un nombre de hasta 80 caracteres.");
  await localTransaction(async db => {
    const current = await readDocument<BoardSnapshot>(db, owner, "board") ?? { revision: 0, notes: [] };
    let boards = boardsIn(current);
    if (kind === "board_create") {
      if (boards.length >= 30) throw new Error("Puedes tener hasta 30 tableros.");
      if (boards.some(board => board.id === boardId)) throw new Error("El tablero ya existe.");
      boards = [...boards, { id: boardId, name: cleanName!, notes: [] }];
    } else {
      if (!boards.some(board => board.id === boardId)) throw new Error("El tablero ya no está disponible.");
      boards = kind === "board_delete" ? boards.filter(board => board.id !== boardId)
        : boards.map(board => board.id === boardId ? { ...board, name: cleanName! } : board);
    }
    await writeDocument(db, owner, "board", withBoards(current, boards));
    await enqueue(db, owner, { id: randomUUID(), kind, boardId, ...(cleanName ? { name: cleanName } : {}), day: dateKey(new Date()) });
  });
  notifyLocalData(); pendingChanged();
}

export function readSyncError(owner: string) { return localTransaction(db => readDocument<string>(db, owner, "sync-error")); }
export async function saveSyncError(owner: string, message: string | null) {
  await localTransaction(db => writeDocument(db, owner, "sync-error", message));
  notifyLocalData();
}
