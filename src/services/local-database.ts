import { openDatabaseAsync, type SQLiteDatabase } from "expo-sqlite";

let database: Promise<SQLiteDatabase> | null = null;
let queue: Promise<unknown> = Promise.resolve();

async function open() {
  const db = await openDatabaseAsync("plan-z.db");
  await db.execAsync("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  const version = await db.getFirstAsync<{ user_version: number }>("PRAGMA user_version");
  if ((version?.user_version ?? 0) < 1) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE activities (owner TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(owner,id));
        CREATE TABLE occurrences (owner TEXT NOT NULL, activity_id TEXT NOT NULL, date TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(owner,activity_id,date));
        CREATE INDEX occurrences_dates ON occurrences(owner,date);
        CREATE TABLE local_documents (owner TEXT NOT NULL, key TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(owner,key));
        CREATE TABLE sync_outbox (sequence INTEGER PRIMARY KEY AUTOINCREMENT, owner TEXT NOT NULL, id TEXT NOT NULL UNIQUE, data TEXT NOT NULL);
        CREATE INDEX outbox_owner ON sync_outbox(owner,sequence);
        PRAGMA user_version = 1;
      `);
    });
  }
  return db;
}

// Every access uses this queue, including reads, so no unrelated query can enter
// another operation's async transaction (also supported by SQLite on web).
export function localTransaction<T>(action: (db: SQLiteDatabase) => Promise<T>): Promise<T> {
  const task = queue.then(async () => {
    database ??= open().catch((error) => { database = null; throw error; });
    const db = await database;
    let result!: T;
    await db.withTransactionAsync(async () => { result = await action(db); });
    return result;
  });
  queue = task.catch(() => undefined);
  return task;
}

export async function readDocument<T>(db: SQLiteDatabase, owner: string, key: string): Promise<T | null> {
  const row = await db.getFirstAsync<{ data: string }>("SELECT data FROM local_documents WHERE owner=? AND key=?", owner, key);
  return row ? JSON.parse(row.data) as T : null;
}

export async function writeDocument(db: SQLiteDatabase, owner: string, key: string, value: unknown) {
  await db.runAsync("INSERT OR REPLACE INTO local_documents(owner,key,data) VALUES (?,?,?)", owner, key, JSON.stringify(value));
}
