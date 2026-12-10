// Registro de eventos de progreso en SQLite (ADR 0005). Solo crece: un evento repetido no cambia nada.
import type { LocalDay, ProgressEvent } from "@euskera/core";
import type { SQLiteDatabase } from "expo-sqlite";

export type Db = Pick<SQLiteDatabase, "execAsync" | "runAsync" | "getAllAsync" | "getFirstAsync" | "withTransactionAsync">;

// Cada paso lleva el registro de la versión i a la i + 1.
const STEPS = [
  "CREATE TABLE events (id TEXT PRIMARY KEY NOT NULL, day TEXT NOT NULL, body TEXT NOT NULL) WITHOUT ROWID",
  // v2: los eventos llevan el instante `at`, y las lecciones `perfect` y `combo`. Los de v1 toman la medianoche
  // UTC de su día y una lección sin bonificaciones.
  `UPDATE events SET body = json_set(body, '$.at', CAST((julianday(day) - 2440587.5) * 86400000 AS INTEGER))
     WHERE json_extract(body, '$.at') IS NULL;
   UPDATE events SET body = json_set(body, '$.perfect', json('false'), '$.combo', 0)
     WHERE json_extract(body, '$.type') = 'lesson_done' AND json_extract(body, '$.perfect') IS NULL`,
  // v3 (P42): qué eventos tiene ya el servidor de cada cuenta, y hasta dónde se bajó de él (y con qué tipos conocidos).
  `CREATE TABLE synced (id TEXT NOT NULL, user TEXT NOT NULL, PRIMARY KEY (id, user)) WITHOUT ROWID;
   CREATE TABLE sync_cursor (user TEXT PRIMARY KEY NOT NULL, received_at TEXT NOT NULL, types TEXT NOT NULL) WITHOUT ROWID`,
];
const VERSION = STEPS.length;

export async function migrate(db: Db): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>("PRAGMA user_version");
  const version = row?.user_version ?? 0;
  if (version > VERSION) throw new Error(`registro de progreso v${version}, esta app entiende hasta v${VERSION}`);
  if (version === VERSION) return;
  await db.withTransactionAsync(async () => {
    for (const step of STEPS.slice(version)) await db.execAsync(step);
    await db.execAsync(`PRAGMA user_version = ${VERSION}`);
  });
}

// withTransactionAsync no es exclusiva: dos BEGIN solapados en la misma conexión se deshacen entre sí.
const writes = new WeakMap<Db, Promise<void>>();

/** Ejecuta `task` en una transacción, en serie con las demás escrituras de esta conexión. */
export function write(db: Db, task: () => Promise<void>): Promise<void> {
  const next = (writes.get(db) ?? Promise.resolve()).catch(() => {}).then(() => db.withTransactionAsync(task));
  writes.set(db, next);
  return next;
}

// Cuántas veces se ha borrado el registro de esta conexión: una sincronización empezada antes no escribe después.
const wipes = new WeakMap<Db, number>();
export const wipeCount = (db: Db) => wipes.get(db) ?? 0;

/** El registro se borró mientras una tarea que empezó antes seguía en marcha. */
export class Wiped extends Error {}

/** Borra el progreso de este dispositivo. Solo al borrar la cuenta (ADR 0005); en serie con las demás escrituras. */
export const wipe = (db: Db) =>
  write(db, async () => {
    wipes.set(db, wipeCount(db) + 1);
    await db.execAsync("DELETE FROM events; DELETE FROM synced; DELETE FROM sync_cursor");
  });

export function append(db: Db, events: readonly ProgressEvent[]): Promise<void> {
  return write(db, async () => {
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
