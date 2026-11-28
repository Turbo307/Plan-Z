import { randomUUID } from "expo-crypto";
import { openDatabaseAsync } from "expo-sqlite";

import { ActivitiesRepository } from "./activities-repository";

let repositoryPromise: Promise<ActivitiesRepository> | null = null;

export function getActivitiesRepository(): Promise<ActivitiesRepository> {
  if (!repositoryPromise) {
    repositoryPromise = openRepository().catch((error: unknown) => {
      repositoryPromise = null;
      throw error;
    });
  }
  return repositoryPromise;
}

async function openRepository(): Promise<ActivitiesRepository> {
  const db = await openDatabaseAsync("plan-z.db");
  try {
    await db.execAsync("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
    const repository = new ActivitiesRepository(
      {
        connection: db,
        transaction: (task) => db.withExclusiveTransactionAsync(task),
      },
      randomUUID,
    );
    await repository.initialize();
    return repository;
  } catch (error) {
    await db.closeAsync();
    throw error;
  }
}
