// Registro de eventos de progreso en SQLite (ADR 0005). Solo crece: un evento repetido no cambia nada.
import type { LocalDay, ProgressEvent } from "@euskera/core";
import type { SQLiteDatabase } from "expo-sqlite";

export type Db = Pick<SQLiteDatabase, "execAsync" | "runAsync" | "getAllAsync" | "getFirstAsync" | "withTransactionAsync">;

const VERSION = 1;

export async function migrate(db: Db): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>("PRAGMA user_version");
  const version = row?.user_version ?? 0;
  if (version > VERSION) throw new Error(`registro de progreso v${version}, esta app entiende hasta v${VERSION}`);
  if (version === VERSION) return;
  await db.withTransactionAsync(async () => {
    await db.execAsync(
      "CREATE TABLE events (id TEXT PRIMARY KEY NOT NULL, day TEXT NOT NULL, body TEXT NOT NULL) WITHOUT ROWID",
    );
    await db.execAsync(`PRAGMA user_version = ${VERSION}`);
  });
}

export async function append(db: Db, events: readonly ProgressEvent[]): Promise<void> {
  await db.withTransactionAsync(async () => {
    for (const e of events)
      await db.runAsync("INSERT OR IGNORE INTO events (id, day, body) VALUES (?, ?, ?)", e.id, e.day, JSON.stringify(e));
  });
}

export async function readAll(db: Db): Promise<ProgressEvent[]> {
  const rows = await db.getAllAsync<{ body: string }>("SELECT body FROM events");
  return rows.map((r) => JSON.parse(r.body) as ProgressEvent);
}

export function localDay(at: Date): LocalDay {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}` as LocalDay;
}
