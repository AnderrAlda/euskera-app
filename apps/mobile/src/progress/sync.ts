// Sincronización del registro de eventos con la cuenta (roadmap P42, ADR 0005).
// Fusionar es unir por id: se sube lo que el servidor no tiene (upsert que ignora repetidos) y se baja lo que el
// dispositivo no tiene (INSERT OR IGNORE). Cada evento lleva su `day`: lo hecho sin red cuenta el día en que se hizo.
// Un evento va a una sola cuenta: lo hecho sin sesión se lo queda la primera que sincroniza, y lo que ya está en una
// cuenta (subido o bajado) no se sube nunca a otra aunque entre en el mismo dispositivo.
import { eventId, instant, type LocalDay, type ProgressEvent } from "@euskera/core";
import { wipeCount, Wiped, write, type Db } from "./log";

/** Un evento como fila de `public.progress_events`: `at` en ISO y el resto del cuerpo en `body`. */
export type Row = { id: string; day: string; at: string; type: string; body: Record<string, unknown> };
export type ServerRow = Row & { received_at: string };

/** El servidor rechaza el contenido (no la red ni los permisos): reintentar igual no servirá. */
export class Rejected extends Error {}

export type Remote = {
  /** Sube las filas; las que el servidor ya tenía se ignoran. Lanza Rejected si alguna fila no es válida, otro error si no puede. */
  push(rows: Row[]): Promise<void>;
  /** Filas con received_at ≥ since (todas si es null), en orden (received_at, id), desde `offset`, como mucho `limit`. */
  pull(since: string | null, offset: number, limit: number): Promise<ServerRow[]>;
};

export const BATCH = 500;
/** received_at es el inicio de la transacción: una fila puede aparecer después de otras más nuevas. Se rebaja el cursor. */
export const PULL_MARGIN_MS = 10 * 60_000;

// Los tipos que esta versión entiende; los de una versión más nueva no se bajan.
const KNOWN: Record<ProgressEvent["type"], true> = {
  lesson_done: true, answer: true, spend: true, report: true, quest_claim: true, placement: true, chest_open: true, reset: true, practice_done: true, outfit: true, goal: true, coin_purchase: true,
};
// El cursor guarda con qué tipos se bajó: si una versión nueva entiende más, vuelve a bajarlo todo una vez.
const TYPES = Object.keys(KNOWN).sort().join(",");

export function toRow(e: ProgressEvent): Row {
  const { id, day, at, type, ...body } = e;
  return { id, day, at: new Date(at).toISOString(), type, body };
}

export function fromRow(r: Row): ProgressEvent | null {
  if (!Object.hasOwn(KNOWN, r.type)) return null;
  return { ...r.body, type: r.type, id: eventId(r.id), day: r.day as LocalDay, at: instant(Date.parse(r.at)) } as ProgressEvent;
}

/** Los eventos del dispositivo que aún no están en ninguna cuenta. */
export async function pending(db: Db, limit = BATCH): Promise<ProgressEvent[]> {
  const rows = await db.getAllAsync<{ body: string }>(
    "SELECT body FROM events e WHERE NOT EXISTS (SELECT 1 FROM synced s WHERE s.id = e.id) LIMIT ?",
    limit,
  );
  return rows.map((r) => JSON.parse(r.body) as ProgressEvent);
}

/** Escribe en serie, salvo si el registro se ha borrado desde `epoch` (al borrar la cuenta): entonces lanza Wiped. */
const writeSince = (db: Db, epoch: number, task: () => Promise<void>) =>
  write(db, async () => {
    if (wipeCount(db) !== epoch) throw new Wiped("registro borrado durante la sincronización");
    await task();
  });

const markSynced = (db: Db, user: string, ids: readonly string[], epoch: number) =>
  writeSince(db, epoch, async () => {
    for (const id of ids) await db.runAsync("INSERT OR IGNORE INTO synced (id, user) VALUES (?, ?)", id, user);
  });

/**
 * Sube una tanda. Si el servidor rechaza alguna fila, prueba una a una: las rechazadas se quedan en el dispositivo
 * (cuentan en él) pero se marcan para no bloquear la cola. Los demás errores (red, sesión) se propagan.
 */
async function push(db: Db, user: string, remote: Remote, batch: ProgressEvent[], epoch: number): Promise<void> {
  try {
    await remote.push(batch.map(toRow));
  } catch (e) {
    if (!(e instanceof Rejected || e instanceof RangeError)) throw e; // RangeError: `at` no es una fecha válida
    if (batch.length === 1) return markSynced(db, user, [batch[0]!.id], epoch);
    for (const one of batch) await push(db, user, remote, [one], epoch);
    return;
  }
  await markSynced(db, user, batch.map((e) => e.id), epoch);
}

/**
 * Una ronda completa: sube todo lo pendiente por tandas y baja lo nuevo del servidor.
 * Devuelve los eventos que el dispositivo no tenía. Es idempotente: repetirla, o cortarla a medias, no duplica nada.
 */
export async function syncOnce(db: Db, user: string, remote: Remote): Promise<ProgressEvent[]> {
  const epoch = wipeCount(db);
  for (let batch = await pending(db); batch.length; batch = await pending(db)) await push(db, user, remote, batch, epoch);

  const cursor = await db.getFirstAsync<{ received_at: string }>(
    "SELECT received_at FROM sync_cursor WHERE user = ? AND types = ?",
    user,
    TYPES,
  );
  const since = cursor && new Date(Date.parse(cursor.received_at) - PULL_MARGIN_MS).toISOString();
  const fresh: ProgressEvent[] = [];
  for (let offset = 0; ; offset += BATCH) {
    const rows = await remote.pull(since, offset, BATCH);
    if (!rows.length) break;
    const latest = Math.max(...rows.map((r) => Date.parse(r.received_at)), cursor ? Date.parse(cursor.received_at) : 0);
    await writeSince(db, epoch, async () => {
      for (const r of rows) {
        const e = fromRow(r);
        if (!e) continue;
        const { changes } = await db.runAsync("INSERT OR IGNORE INTO events (id, day, body) VALUES (?, ?, ?)", e.id, e.day, JSON.stringify(e));
        if (changes) fresh.push(e);
        await db.runAsync("INSERT OR IGNORE INTO synced (id, user) VALUES (?, ?)", e.id, user);
      }
      await db.runAsync(
        `INSERT INTO sync_cursor (user, received_at, types) VALUES (?, ?, ?)
           ON CONFLICT (user) DO UPDATE SET received_at = excluded.received_at, types = excluded.types`,
        user,
        new Date(latest).toISOString(),
        TYPES,
      );
    });
    if (rows.length < BATCH) break;
  }
  return fresh;
}

/** Esperas entre reintentos tras fallos seguidos; la última se repite. */
export const RETRY_MS = [5_000, 15_000, 60_000, 300_000];

export type Syncer = { kick(): void; stop(): void };

/**
 * Cola de sincronización: `kick` lanza una ronda, o la encadena si ya hay una en marcha. Si una ronda falla (sin red,
 * servidor caído), se reintenta sola con esperas crecientes hasta que vaya bien o llegue otro `kick`.
 */
export function createSyncer(run: () => Promise<void>): Syncer {
  let running = false;
  let again = false;
  let stopped = false;
  let failures = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;

  const kick = () => {
    if (stopped) return;
    if (running) {
      again = true;
      return;
    }
    clearTimeout(retry);
    running = true;
    run().then(
      () => {
        failures = 0;
      },
      () => {
        failures++;
        if (!stopped) retry = setTimeout(kick, RETRY_MS[Math.min(failures, RETRY_MS.length) - 1]);
      },
    ).finally(() => {
      running = false;
      if (again) {
        again = false;
        kick();
      }
    });
  };
  return {
    kick,
    stop() {
      stopped = true;
      clearTimeout(retry);
    },
  };
}
