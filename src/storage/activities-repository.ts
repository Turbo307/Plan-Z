import type { SQLiteDatabase } from "expo-sqlite";

import { LISTS, RECURRENCES, REMINDERS, dateKey, occursOn, parseActivityDate, type NewActivity, type SavedActivity } from "../utils/activity";
import { localDate, type ActivityOccurrence } from "../utils/activity-progress";

const SCHEMA_VERSION = 3;

type Executor = Pick<SQLiteDatabase, "execAsync" | "runAsync" | "getAllAsync" | "getFirstAsync">;

export type ActivityDatabase = {
  connection: Executor;
  transaction: (task: (transaction: Executor) => Promise<void>) => Promise<void>;
};

export type ActivitiesSnapshot = {
  activities: SavedActivity[];
  occurrences: ActivityOccurrence[];
};

export function activityAccountKey(backend: string, userId: number): string {
  if (!Number.isSafeInteger(userId) || userId <= 0) throw new Error("Invalid account");
  const url = new URL(backend);
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Invalid backend");
  return JSON.stringify([url.href.replace(/\/+$/, ""), userId]);
}

function validateActivity(value: unknown): asserts value is NewActivity & { id: string } {
  if (!value || typeof value !== "object") throw new Error("Invalid activity");
  const activity = value as Record<string, unknown>;
  const date = typeof activity.date === "string" && /^(\d{4})-(\d{2})-(\d{2})$/.exec(activity.date);
  if (
    typeof activity.id !== "string" || !activity.id ||
    typeof activity.title !== "string" || !activity.title.trim() || activity.title.length > 120 ||
    !date || !parseActivityDate(`${date[3]}/${date[2]}/${date[1]}`) ||
    typeof activity.time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(activity.time) ||
    !REMINDERS.some((option) => option === activity.reminder) ||
    !RECURRENCES.some((option) => option === activity.recurrence) ||
    !LISTS.some((option) => option === activity.list)
  ) throw new Error("Invalid activity");
}

const INSERT_ACTIVITY = `INSERT INTO activities
  (owner_key, id, title, date, time, reminder, recurrence, list, created_at, updated_at, tracking_start)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

async function insertActivity(db: Executor, owner: string, activity: SavedActivity, timestamp: number) {
  await db.runAsync(
    INSERT_ACTIVITY,
    owner, activity.id, activity.title, activity.date, activity.time,
    activity.reminder, activity.recurrence, activity.list, timestamp, timestamp, activity.trackingStart,
  );
}

/** Serialize database operations so saves and account changes cannot interleave. */
export class ActivitiesRepository {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly database: ActivityDatabase,
    private readonly createId: () => string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task);
    this.queue = result.catch(() => undefined);
    return result;
  }

  initialize(): Promise<void> {
    return this.enqueue(async () => {
      await this.database.transaction(async (db) => {
        const version = await db.getFirstAsync<{ user_version: number }>("PRAGMA user_version");
        if ((version?.user_version ?? 0) > SCHEMA_VERSION) throw new Error("Unsupported database version");
        if (version?.user_version === SCHEMA_VERSION) return;
        if (!version?.user_version) await db.execAsync(`
          CREATE TABLE activities (
            owner_key TEXT NOT NULL,
            id TEXT NOT NULL,
            title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
            date TEXT NOT NULL,
            time TEXT NOT NULL,
            reminder TEXT NOT NULL,
            recurrence TEXT NOT NULL,
            list TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL,
            PRIMARY KEY (owner_key, id)
          );
          CREATE INDEX activities_owner_date ON activities(owner_key, date, time);
        `);
        // Legacy activities have no completion history. Start tracking today,
        // rather than counting every earlier unchecked date as a failure.
        if ((version?.user_version ?? 0) < 2) {
          await db.execAsync(`
          ALTER TABLE activities ADD COLUMN tracking_start TEXT NOT NULL DEFAULT '';
          ALTER TABLE activities ADD COLUMN generated_through TEXT;
          CREATE TABLE activity_occurrences (
            owner_key TEXT NOT NULL,
            activity_id TEXT NOT NULL,
            scheduled_date TEXT NOT NULL,
            title TEXT NOT NULL,
            time TEXT NOT NULL,
            category TEXT NOT NULL,
            completed_at INTEGER,
            PRIMARY KEY (owner_key, activity_id, scheduled_date)
          );
          CREATE INDEX occurrences_owner_date ON activity_occurrences(owner_key, scheduled_date, category);
        `);
          await db.runAsync("UPDATE activities SET tracking_start = MAX(date, ?)", dateKey(this.now()));
        }
        await db.execAsync(`
          ALTER TABLE activities ADD COLUMN effective_from TEXT;
          ALTER TABLE activities ADD COLUMN archived_at INTEGER;
          PRAGMA user_version = 3;
        `);
      });
    });
  }

  private requireOwner(owner: string) {
    if (!owner) throw new Error("An account is required");
  }

  private async snapshot(owner: string, db = this.database.connection): Promise<ActivitiesSnapshot> {
    const activities = await db.getAllAsync<SavedActivity>(
      `SELECT id, title, date, time, reminder, recurrence, list, tracking_start AS trackingStart,
              effective_from AS effectiveFrom FROM activities
       WHERE owner_key = ? AND archived_at IS NULL ORDER BY date, time, created_at, id`, owner,
    );
    const occurrences = await db.getAllAsync<ActivityOccurrence>(
      `SELECT activity_id AS activityId, scheduled_date AS date, title, time,
              category AS list, completed_at AS completedAt
       FROM activity_occurrences WHERE owner_key = ? ORDER BY scheduled_date, time, activity_id`, owner,
    );
    return { activities, occurrences };
  }

  /** Fill elapsed days even if the app was closed; never overwrite saved history. */
  private async generateDueOccurrences(owner: string, db: Executor, today: string) {
    const activities = await db.getAllAsync<SavedActivity & { generatedThrough: string | null }>(
      `SELECT id, title, date, time, reminder, recurrence, list,
              tracking_start AS trackingStart, effective_from AS effectiveFrom, generated_through AS generatedThrough
       FROM activities WHERE owner_key = ? AND archived_at IS NULL AND tracking_start <= ?
       AND (generated_through IS NULL OR generated_through < ?)`, owner, today, today,
    );
    for (const activity of activities) {
      let start = localDate(activity.generatedThrough ?? activity.trackingStart);
      if (activity.generatedThrough) start.setDate(start.getDate() + 1);
      if (activity.effectiveFrom && dateKey(start) < activity.effectiveFrom) start = localDate(activity.effectiveFrom);
      const values: (string | number | null)[] = [];
      let rows = 0;
      const flush = async () => {
        if (!rows) return;
        await db.runAsync(
          `INSERT INTO activity_occurrences
           (owner_key, activity_id, scheduled_date, title, time, category, completed_at)
           VALUES ${Array(rows).fill("(?, ?, ?, ?, ?, ?, ?)").join(",")}
           ON CONFLICT(owner_key, activity_id, scheduled_date) DO NOTHING`, values,
        );
        values.length = 0;
        rows = 0;
      };
      for (const day = start; dateKey(day) <= today; day.setDate(day.getDate() + 1)) {
        if (!occursOn(activity, day)) continue;
        values.push(owner, activity.id, dateKey(day), activity.title, activity.time, activity.list, null);
        rows++;
        if (rows === 100) await flush();
      }
      await flush();
      await db.runAsync("UPDATE activities SET generated_through = ? WHERE owner_key = ? AND id = ?",
        today, owner, activity.id);
    }
  }

  load(owner: string): Promise<ActivitiesSnapshot> {
    return this.enqueue(async () => {
      this.requireOwner(owner);
      let next!: ActivitiesSnapshot;
      await this.database.transaction(async (db) => {
        await this.generateDueOccurrences(owner, db, dateKey(this.now()));
        next = await this.snapshot(owner, db);
      });
      return next;
    });
  }

  add(owner: string, data: NewActivity): Promise<ActivitiesSnapshot> {
    return this.enqueue(async () => {
      this.requireOwner(owner);
      const now = this.now();
      const today = dateKey(now);
      const activity = { ...data, id: this.createId(), trackingStart: data.date > today ? data.date : today, effectiveFrom: null };
      validateActivity(activity);
      let next!: ActivitiesSnapshot;
      await this.database.transaction(async (db) => {
        await insertActivity(db, owner, activity, now.getTime());
        await this.generateDueOccurrences(owner, db, today);
        next = await this.snapshot(owner, db);
      });
      return next;
    });
  }

  update(owner: string, activityId: string, data: NewActivity): Promise<ActivitiesSnapshot> {
    return this.enqueue(async () => {
      this.requireOwner(owner);
      const now = this.now();
      const today = dateKey(now);
      validateActivity({ ...data, id: activityId });
      let next!: ActivitiesSnapshot;
      await this.database.transaction(async (db) => {
        const original = await db.getFirstAsync<{ date: string }>(
          "SELECT date FROM activities WHERE owner_key = ? AND id = ? AND archived_at IS NULL", owner, activityId,
        );
        if (!original) throw new Error("Activity unavailable");
        // An existing recurrence may have an old anchor. Keep it unless the user
        // explicitly reschedules to today or a future date.
        if (data.date < today && data.date !== original.date) throw new Error("Invalid activity date");
        await this.generateDueOccurrences(owner, db, today);
        await db.runAsync(
          "DELETE FROM activity_occurrences WHERE owner_key = ? AND activity_id = ? AND scheduled_date >= ? AND completed_at IS NULL",
          owner, activityId, today,
        );
        const yesterday = localDate(today);
        yesterday.setDate(yesterday.getDate() - 1);
        await db.runAsync(
          `UPDATE activities SET title = ?, date = ?, time = ?, reminder = ?, recurrence = ?, list = ?,
           updated_at = ?, effective_from = ?, generated_through = ?, tracking_start = MIN(tracking_start, ?)
           WHERE owner_key = ? AND id = ? AND archived_at IS NULL`,
          data.title, data.date, data.time, data.reminder, data.recurrence, data.list,
          now.getTime(), today, dateKey(yesterday), data.date > today ? data.date : today, owner, activityId,
        );
        await this.generateDueOccurrences(owner, db, today);
        next = await this.snapshot(owner, db);
      });
      return next;
    });
  }

  archive(owner: string, activityId: string): Promise<ActivitiesSnapshot> {
    return this.enqueue(async () => {
      this.requireOwner(owner);
      const now = this.now();
      const today = dateKey(now);
      let next!: ActivitiesSnapshot;
      await this.database.transaction(async (db) => {
        await this.generateDueOccurrences(owner, db, today);
        const result = await db.runAsync(
          "UPDATE activities SET archived_at = ?, updated_at = ? WHERE owner_key = ? AND id = ? AND archived_at IS NULL",
          now.getTime(), now.getTime(), owner, activityId,
        );
        if (result.changes !== 1) throw new Error("Activity unavailable");
        await db.runAsync(
          "DELETE FROM activity_occurrences WHERE owner_key = ? AND activity_id = ? AND scheduled_date >= ? AND completed_at IS NULL",
          owner, activityId, today,
        );
        next = await this.snapshot(owner, db);
      });
      return next;
    });
  }

  setCompleted(owner: string, activityId: string, date: string, completed: boolean): Promise<ActivitiesSnapshot> {
    return this.enqueue(async () => {
      this.requireOwner(owner);
      const now = this.now();
      const today = dateKey(now);
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
      if (!match || !parseActivityDate(`${match[3]}/${match[2]}/${match[1]}`) || date > today || typeof completed !== "boolean") {
        throw new Error("Invalid completion date");
      }
      let next!: ActivitiesSnapshot;
      await this.database.transaction(async (db) => {
        await this.generateDueOccurrences(owner, db, today);
        const result = await db.runAsync(
          `UPDATE activity_occurrences
           SET completed_at = CASE WHEN ? = 1 THEN COALESCE(completed_at, ?) ELSE NULL END
           WHERE owner_key = ? AND activity_id = ? AND scheduled_date = ?
           AND EXISTS (SELECT 1 FROM activities WHERE owner_key = ? AND id = ? AND archived_at IS NULL)`,
          completed ? 1 : 0, now.getTime(), owner, activityId, date, owner, activityId,
        );
        if (result.changes !== 1) throw new Error("Occurrence unavailable");
        next = await this.snapshot(owner, db);
      });
      return next;
    });
  }
}
