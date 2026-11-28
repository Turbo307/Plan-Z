import type { SQLiteDatabase } from "expo-sqlite";

import { LISTS, RECURRENCES, REMINDERS, parseActivityDate, type SavedActivity } from "../utils/activity";

const SCHEMA_VERSION = 1;

type Executor = Pick<SQLiteDatabase, "execAsync" | "runAsync" | "getAllAsync" | "getFirstAsync">;

export type ActivityDatabase = {
  connection: Executor;
  transaction: (task: (transaction: Executor) => Promise<void>) => Promise<void>;
};

export type ActivitiesSnapshot = {
  activities: SavedActivity[];
};

export function activityAccountKey(backend: string, userId: number): string {
  if (!Number.isSafeInteger(userId) || userId <= 0) throw new Error("Invalid account");
  const url = new URL(backend);
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Invalid backend");
  return JSON.stringify([url.href.replace(/\/+$/, ""), userId]);
}

function validateActivity(value: unknown): asserts value is SavedActivity {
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
  (owner_key, id, title, date, time, reminder, recurrence, list, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

async function insertActivity(db: Executor, owner: string, activity: SavedActivity, timestamp: number) {
  await db.runAsync(
    INSERT_ACTIVITY,
    owner, activity.id, activity.title, activity.date, activity.time,
    activity.reminder, activity.recurrence, activity.list, timestamp, timestamp,
  );
}

/** Serialize database operations so saves and account changes cannot interleave. */
export class ActivitiesRepository {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly database: ActivityDatabase,
    private readonly createId: () => string,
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
        await db.execAsync(`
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
          PRAGMA user_version = 1;
        `);
      });
    });
  }

  private requireOwner(owner: string) {
    if (!owner) throw new Error("An account is required");
  }

  private async snapshot(owner: string, db = this.database.connection): Promise<ActivitiesSnapshot> {
    const activities = await db.getAllAsync<SavedActivity>(
      `SELECT id, title, date, time, reminder, recurrence, list FROM activities
       WHERE owner_key = ? ORDER BY date, time, created_at, id`, owner,
    );
    return { activities };
  }

  load(owner: string): Promise<ActivitiesSnapshot> {
    return this.enqueue(() => {
      this.requireOwner(owner);
      return this.snapshot(owner);
    });
  }

  add(owner: string, data: Omit<SavedActivity, "id">): Promise<ActivitiesSnapshot> {
    return this.enqueue(async () => {
      this.requireOwner(owner);
      const activity = { ...data, id: this.createId() };
      validateActivity(activity);
      let next!: ActivitiesSnapshot;
      await this.database.transaction(async (db) => {
        await insertActivity(db, owner, activity, Date.now());
        next = await this.snapshot(owner, db);
      });
      return next;
    });
  }
}
