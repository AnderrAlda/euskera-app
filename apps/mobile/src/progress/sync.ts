// Sincronización del registro de eventos con la cuenta (roadmap P42, ADR 0005).
// Fusionar es unir por id: se sube lo que el servidor no tiene (upsert que ignora repetidos) y se baja lo que el
// dispositivo no tiene (INSERT OR IGNORE). Cada evento lleva su `day`: lo hecho sin red cuenta el día en que se hizo.
import { eventId, instant, type LocalDay, type ProgressEvent } from "@euskera/core";
import { write, type Db } from "./log";

/** Un evento como fila de `public.progress_events`: `at` en ISO y el resto del cuerpo en `body`. */
export type Row = { id: string; day: string; at: string; type: string; body: Record<string, unknown> };
export type ServerRow = Row & { received_at: string };

export type Remote = {
  /** Sube las filas; las que el servidor ya tenía se ignoran. Lanza si no puede. */
  push(rows: Row[]): Promise<void>;
  /** Filas con received_at ≥ since (todas si es null), en orden (received_at, id), desde `offset`, como mucho `limit`. */
  pull(since: string | null, offset: number, limit: number): Promise<ServerRow[]>;
};

export const BATCH = 500;
/** received_at es el inicio de la transacción: una fila puede aparecer después de otras más nuevas. Se rebaja el cursor. */
export const PULL_MARGIN_MS = 10 * 60_000;

// Los tipos que esta versión entiende; los de una versión más nueva no se bajan.
const KNOWN: Record<ProgressEvent["type"], true> = {
  lesson_done: true, answer: true, spend: true, report: true, quest_claim: true, placement: true, chest_open: true,
};

export function toRow(e: ProgressEvent): Row {
  const { id, day, at, type, ...body } = e;
  return { id, day, at: new Date(at).toISOString(), type, body };
}

export function fromRow(r: Row): ProgressEvent | null {
  if (!Object.hasOwn(KNOWN, r.type)) return null;
  return { ...r.body, type: r.type, id: eventId(r.id), day: r.day as LocalDay, at: instant(Date.parse(r.at)) } as ProgressEvent;
}

/** Los eventos del dispositivo que el servidor de `user` aún no tiene. */
export async function pending(db: Db, user: string, limit = BATCH): Promise<ProgressEvent[]> {
  const rows = await db.getAllAsync<{ body: string }>(
    "SELECT body FROM events e WHERE NOT EXISTS (SELECT 1 FROM synced s WHERE s.user = ? AND s.id = e.id) LIMIT ?",
    user,
    limit,
  );
  return rows.map((r) => JSON.parse(r.body) as ProgressEvent);
}

/**
 * Una ronda completa: sube todo lo pendiente por tandas y baja lo nuevo del servidor.
 * Devuelve los eventos que el dispositivo no tenía. Es idempotente: repetirla, o cortarla a medias, no duplica nada.
 */
export async function syncOnce(db: Db, user: string, remote: Remote): Promise<ProgressEvent[]> {
  for (let batch = await pending(db, user); batch.length; batch = await pending(db, user)) {
    await remote.push(batch.map(toRow));
    await write(db, async () => {
      for (const e of batch) await db.runAsync("INSERT OR IGNORE INTO synced (user, id) VALUES (?, ?)", user, e.id);
    });
  }

  const cursor = await db.getFirstAsync<{ received_at: string }>("SELECT received_at FROM sync_cursor WHERE user = ?", user);
  const since = cursor && new Date(Date.parse(cursor.received_at) - PULL_MARGIN_MS).toISOString();
  const fresh: ProgressEvent[] = [];
  for (let offset = 0; ; offset += BATCH) {
    const rows = await remote.pull(since, offset, BATCH);
    if (!rows.length) break;
    const latest = Math.max(...rows.map((r) => Date.parse(r.received_at)), cursor ? Date.parse(cursor.received_at) : 0);
    await write(db, async () => {
      for (const r of rows) {
        const e = fromRow(r);
        if (!e) continue;
        const { changes } = await db.runAsync("INSERT OR IGNORE INTO events (id, day, body) VALUES (?, ?, ?)", e.id, e.day, JSON.stringify(e));
        if (changes) fresh.push(e);
        await db.runAsync("INSERT OR IGNORE INTO synced (user, id) VALUES (?, ?)", user, e.id);
      }
      await db.runAsync(
        "INSERT INTO sync_cursor (user, received_at) VALUES (?, ?) ON CONFLICT (user) DO UPDATE SET received_at = excluded.received_at",
        user,
        new Date(latest).toISOString(),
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
