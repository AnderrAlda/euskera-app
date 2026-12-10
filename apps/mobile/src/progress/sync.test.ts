/// <reference types="node" />
import { derive, eventId, instant, parseLocalDay, type ProgressEvent } from "@euskera/core";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { append, migrate, readAll } from "./log";
import { open } from "./sqlite.testing";
import { BATCH, createSyncer, fromRow, pending, PULL_MARGIN_MS, Rejected, RETRY_MS, syncOnce, toRow, type Remote, type ServerRow } from "./sync";

async function device() {
  const db = open(join(mkdtempSync(join(tmpdir(), "euskera-app-sync-")), "progress.db"));
  await migrate(db);
  return db;
}

// El servidor en memoria: upsert que ignora repetidos por id, received_at de su reloj, y la red que se puede cortar.
function server() {
  const rows: ServerRow[] = [];
  let clock = Date.parse("2026-12-10T08:00:00Z");
  const s = {
    rows,
    offline: false,
    pushes: 0,
    pulls: [] as (string | null)[],
    tick: (ms: number) => (clock += ms),
    remote: {
      async push(batch) {
        if (s.offline) throw new Error("sin red");
        s.pushes++;
        for (const r of batch)
          if (!rows.some((x) => x.id === r.id)) rows.push({ ...structuredClone(r), received_at: new Date((clock += 1)).toISOString() });
      },
      async pull(since, offset, limit) {
        if (s.offline) throw new Error("sin red");
        s.pulls.push(since);
        return rows
          .filter((r) => since === null || Date.parse(r.received_at) >= Date.parse(since))
          .sort((a, b) => Date.parse(a.received_at) - Date.parse(b.received_at) || a.id.localeCompare(b.id))
          .slice(offset, offset + limit);
      },
    } satisfies Remote,
  };
  return s;
}

const at = (iso: string) => instant(Date.parse(iso));
const lesson = (id: string, day: string, xp = 10): ProgressEvent => ({
  id: eventId(id), day: parseLocalDay(day), at: at(`${day}T10:00:00Z`), type: "lesson_done", lesson: `u/${id}`, xp, perfect: false, combo: 0,
});
const spend = (id: string, day: string): ProgressEvent => ({
  id: eventId(id), day: parseLocalDay(day), at: at(`${day}T11:00:00Z`), type: "spend", item: "shield", coins: 100,
});
const dec10 = parseLocalDay("2026-12-10");
const now = at("2026-12-10T20:00:00Z");
const ANE = "user-ane";

describe("toRow / fromRow", () => {
  it("van y vuelven sin perder nada", () => {
    const e: ProgressEvent = { id: eventId("q"), day: dec10, at: at("2026-12-10T09:30:00.123Z"), type: "quest_claim", quest: "q1", questDay: dec10, coins: 5 };
    expect(toRow(e)).toEqual({ id: "q", day: "2026-12-10", at: "2026-12-10T09:30:00.123Z", type: "quest_claim", body: { quest: "q1", questDay: "2026-12-10", coins: 5 } });
    // Postgres devuelve timestamptz con otra forma: el instante es el mismo.
    expect(fromRow({ ...toRow(e), at: "2026-12-10 09:30:00.123+00" })).toEqual(e);
  });

  it("no baja tipos que esta versión no entiende", () => {
    expect(fromRow({ id: "x", day: "2026-12-10", at: "2026-12-10T09:00:00Z", type: "futuro", body: {} })).toBeNull();
    expect(fromRow({ id: "x", day: "2026-12-10", at: "2026-12-10T09:00:00Z", type: "toString", body: {} })).toBeNull();
  });
});

describe("syncOnce", () => {
  it("lo practicado sin red sube al volver y el segundo dispositivo deriva el mismo estado", async () => {
    const s = server();
    const phone = await device();
    const tablet = await device();
    await append(phone, [lesson("a", "2026-12-08")]);
    await syncOnce(phone, ANE, s.remote);

    // En el monte, sin red, dos días seguidos.
    s.offline = true;
    await append(phone, [lesson("b", "2026-12-09"), lesson("c", "2026-12-10")]);
    await expect(syncOnce(phone, ANE, s.remote)).rejects.toThrow("sin red");
    s.offline = false;
    await syncOnce(phone, ANE, s.remote);

    // La tablet tenía algo suyo sin cuenta; al entrar, sube lo suyo y baja lo del móvil.
    await append(tablet, [spend("t", "2026-12-10")]);
    const fresh = await syncOnce(tablet, ANE, s.remote);
    expect(fresh.map((e) => e.id).sort()).toEqual(["a", "b", "c"]);
    await syncOnce(phone, ANE, s.remote);

    const phoneState = derive(await readAll(phone), dec10, now);
    const tabletState = derive(await readAll(tablet), dec10, now);
    expect(phoneState).toMatchObject({ xp: 30, streak: 3 });
    expect(tabletState).toEqual(phoneState);
    expect(s.rows).toHaveLength(4);
  });

  it("es idempotente: una segunda ronda no sube nada y no trae nada", async () => {
    const s = server();
    const db = await device();
    await append(db, [lesson("a", "2026-12-10")]);
    await syncOnce(db, ANE, s.remote);
    const pushes = s.pushes;
    expect(await syncOnce(db, ANE, s.remote)).toEqual([]);
    expect(s.pushes).toBe(pushes);
    expect(await pending(db)).toEqual([]);
  });

  it("si la subida falla no marca nada, y reintentar no duplica en el servidor", async () => {
    const s = server();
    const db = await device();
    await append(db, [lesson("a", "2026-12-10"), lesson("b", "2026-12-10")]);
    // El servidor guarda la tanda pero la respuesta se pierde.
    const lost: Remote = { ...s.remote, push: async (rows) => { await s.remote.push(rows); throw new Error("se cortó"); } };
    await expect(syncOnce(db, ANE, lost)).rejects.toThrow("se cortó");
    expect(await pending(db)).toHaveLength(2);
    await syncOnce(db, ANE, s.remote);
    expect(s.rows.map((r) => r.id).sort()).toEqual(["a", "b"]);
    expect(await pending(db)).toEqual([]);
  });

  it("sube y baja por tandas", async () => {
    const s = server();
    const phone = await device();
    const many = Array.from({ length: BATCH * 2 + 3 }, (_, i) => lesson(`e${i}`, "2026-12-10", 1));
    await append(phone, many);
    await syncOnce(phone, ANE, s.remote);
    expect(s.pushes).toBe(3);
    const tablet = await device();
    expect(await syncOnce(tablet, ANE, s.remote)).toHaveLength(many.length);
    expect(derive(await readAll(tablet), dec10, now).xp).toBe(many.length);
  });

  it("después baja solo lo reciente, con margen para lo que llegó tarde", async () => {
    const s = server();
    const tablet = await device();
    s.rows.push({ ...toRow(lesson("a", "2026-12-09")), received_at: "2026-12-10T08:00:00.000Z" });
    await syncOnce(tablet, ANE, s.remote);
    expect(s.pulls).toEqual([null]);
    // Una fila confirmada tarde, con received_at anterior al cursor pero dentro del margen.
    s.rows.push({ ...toRow(lesson("b", "2026-12-10")), received_at: new Date(Date.parse("2026-12-10T08:00:00Z") - PULL_MARGIN_MS / 2).toISOString() });
    const fresh = await syncOnce(tablet, ANE, s.remote);
    expect(s.pulls[1]).toBe(new Date(Date.parse("2026-12-10T08:00:00Z") - PULL_MARGIN_MS).toISOString());
    expect(fresh.map((e) => e.id)).toEqual(["b"]);
  });

  it("lo de una cuenta no sube nunca a otra; lo hecho sin sesión va a la primera que entra", async () => {
    const ane = server();
    const jon = server();
    const db = await device();
    ane.rows.push({ ...toRow(lesson("de-ane", "2026-12-09")), received_at: "2026-12-10T07:00:00.000Z" });
    await append(db, [lesson("sin-sesion", "2026-12-10")]);
    await syncOnce(db, ANE, ane.remote);
    expect(ane.rows.map((r) => r.id).sort()).toEqual(["de-ane", "sin-sesion"]);

    // Ane sale y Jon entra en el mismo dispositivo: solo sube lo que hizo Jon.
    await append(db, [lesson("de-jon", "2026-12-10")]);
    await syncOnce(db, "user-jon", jon.remote);
    expect(jon.rows.map((r) => r.id)).toEqual(["de-jon"]);
  });

  it("un evento que el servidor rechaza se queda en el dispositivo y no bloquea los demás", async () => {
    const s = server();
    const db = await device();
    const bad = { ...lesson("malo", "2026-12-10"), lesson: "x".repeat(5000) };
    await append(db, [lesson("a", "2026-12-10"), bad, lesson("b", "2026-12-10")]);
    const strict: Remote = {
      ...s.remote,
      async push(rows) {
        if (rows.some((r) => JSON.stringify(r.body).length > 4096)) throw new Rejected("body demasiado grande");
        await s.remote.push(rows);
      },
    };
    await syncOnce(db, ANE, strict);
    expect(s.rows.map((r) => r.id).sort()).toEqual(["a", "b"]);
    expect(await pending(db)).toEqual([]);
    expect(await readAll(db)).toHaveLength(3);
  });

  it("un error de red no marca nada como rechazado", async () => {
    const s = server();
    const db = await device();
    await append(db, [lesson("a", "2026-12-10")]);
    s.offline = true;
    await expect(syncOnce(db, ANE, s.remote)).rejects.toThrow("sin red");
    expect(await pending(db)).toHaveLength(1);
  });

  it("si la app entiende tipos nuevos, vuelve a bajarlo todo una vez", async () => {
    const s = server();
    const db = await device();
    s.rows.push({ ...toRow(lesson("a", "2026-12-10")), received_at: "2026-12-10T08:00:00.000Z" });
    await syncOnce(db, ANE, s.remote);
    // Una versión anterior guardó el cursor con otros tipos.
    await db.runAsync("UPDATE sync_cursor SET types = 'lesson_done'");
    await syncOnce(db, ANE, s.remote);
    expect(s.pulls).toEqual([null, null]);
    await syncOnce(db, ANE, s.remote);
    expect(s.pulls[2]).not.toBeNull();
  });
});

describe("createSyncer", () => {
  afterEach(() => vi.useRealTimers());

  it("reintenta con esperas crecientes hasta que va bien", async () => {
    vi.useFakeTimers();
    let fails = 3;
    const run = vi.fn(async () => {
      if (fails-- > 0) throw new Error("sin red");
    });
    createSyncer(run).kick();
    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(RETRY_MS[0]! - 1);
    expect(run).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(run).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(RETRY_MS[1]!);
    expect(run).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(RETRY_MS[2]!);
    expect(run).toHaveBeenCalledTimes(4); // esta va bien
    await vi.advanceTimersByTimeAsync(RETRY_MS.at(-1)! * 3);
    expect(run).toHaveBeenCalledTimes(4);
  });

  it("no solapa rondas: un kick durante una ronda encadena una sola más", async () => {
    let release!: () => void;
    let active = 0;
    let maxActive = 0;
    const run = vi.fn(async () => {
      maxActive = Math.max(maxActive, ++active);
      if (run.mock.calls.length === 1) await new Promise<void>((r) => (release = r));
      active--;
    });
    const syncer = createSyncer(run);
    syncer.kick();
    syncer.kick();
    syncer.kick();
    release();
    await vi.waitFor(() => expect(run).toHaveBeenCalledTimes(2));
    expect(maxActive).toBe(1);
  });

  it("stop cancela los reintentos", async () => {
    vi.useFakeTimers();
    const run = vi.fn(async () => {
      throw new Error("sin red");
    });
    const syncer = createSyncer(run);
    syncer.kick();
    await vi.advanceTimersByTimeAsync(0);
    syncer.stop();
    syncer.kick();
    await vi.advanceTimersByTimeAsync(RETRY_MS.at(-1)! * 2);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
