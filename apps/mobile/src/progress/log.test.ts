/// <reference types="node" />
import { derive, eventId, instant, parseLocalDay, type ProgressEvent } from "@euskera/core";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { append, localDay, migrate, readAll } from "./log";
import { open } from "./sqlite.testing";

const lesson = (id: string, day: string, xp = 10): ProgressEvent => ({
  id: eventId(id),
  day: parseLocalDay(day),
  at: instant(Date.parse(`${day}T12:00:00Z`)),
  type: "lesson_done",
  lesson: `l_${id}`,
  xp,
  perfect: false,
  combo: 0,
});
const dec5 = parseLocalDay("2026-12-05");
const now = instant(Date.parse("2026-12-05T18:00:00Z"));

async function fresh() {
  const path = join(mkdtempSync(join(tmpdir(), "euskera-app-progress-")), "progress.db");
  const db = open(path);
  await migrate(db);
  return { db, path };
}

describe("registro de progreso", () => {
  it("conserva los eventos al cerrar y volver a abrir la base", async () => {
    const { db, path } = await fresh();
    const answer: ProgressEvent = { id: eventId("r"), day: dec5, at: now, type: "answer", verdict: "wrong", words: ["etxe"], tags: [] };
    await append(db, [lesson("a", "2026-12-04"), lesson("b", "2026-12-05"), answer]);
    db.close();

    const reopened = open(path);
    await migrate(reopened);
    const state = derive(await readAll(reopened), dec5, now);
    expect(state).toMatchObject({ xp: 20, streak: 2 });
    expect(state.srs.get("word:etxe")).toMatchObject({ due: dec5, lapses: 1 });
  });

  it("guarda una sola vez un evento que llega repetido", async () => {
    const { db } = await fresh();
    const events = [lesson("a", "2026-12-04"), lesson("b", "2026-12-05")];
    await append(db, events);
    await append(db, [...events, events[0]!]);
    expect(await readAll(db)).toHaveLength(2);
    expect(derive(await readAll(db), dec5, now)).toMatchObject({ xp: 20, streak: 2 });
  });

  it("guarda las dos tandas cuando dos escrituras se solapan", async () => {
    const { db } = await fresh();
    await Promise.all([append(db, [lesson("a", "2026-12-04")]), append(db, [lesson("b", "2026-12-05")])]);
    expect(derive(await readAll(db), dec5, now)).toMatchObject({ xp: 20, streak: 2 });
  });

  it("devuelve cada evento tal como se escribió", async () => {
    const { db } = await fresh();
    const e = lesson("it's «kaixo»", "2026-12-05", 15);
    await append(db, [e]);
    expect(await readAll(db)).toEqual([e]);
  });

  it("no abre un registro de una versión más nueva de la app", async () => {
    const { db } = await fresh();
    await db.execAsync("PRAGMA user_version = 4");
    await expect(migrate(db)).rejects.toThrow(/hasta v3/);
  });

  it("completa los eventos de un registro v1, sin instante ni bonificaciones", async () => {
    const db = open(join(mkdtempSync(join(tmpdir(), "euskera-app-progress-")), "progress.db"));
    await db.execAsync(
      "CREATE TABLE events (id TEXT PRIMARY KEY NOT NULL, day TEXT NOT NULL, body TEXT NOT NULL) WITHOUT ROWID; PRAGMA user_version = 1",
    );
    const v1 = [
      { id: "a", day: "2026-12-04", type: "lesson_done", lesson: "proba", xp: 10 },
      { id: "b", day: "2026-12-05", type: "answer", verdict: "wrong", words: ["etxe"], tags: [] },
    ];
    for (const e of v1) await db.runAsync("INSERT INTO events (id, day, body) VALUES (?, ?, ?)", e.id, e.day, JSON.stringify(e));

    await migrate(db);
    const events = await readAll(db);
    expect(events).toContainEqual({ ...v1[0], at: Date.parse("2026-12-04T00:00:00Z"), perfect: false, combo: 0 });
    expect(events).toContainEqual({ ...v1[1], at: Date.parse("2026-12-05T00:00:00Z") });
    expect(derive(events, dec5, now)).toMatchObject({ xp: 10, streak: 1, coins: 10, lives: 5 });
  });
});

describe("localDay", () => {
  it("usa la fecha del reloj local, no la de UTC", () => {
    expect(localDay(new Date(2026, 11, 7, 23, 59))).toBe("2026-12-07");
    expect(localDay(new Date(2026, 0, 1, 0, 0))).toBe("2026-01-01");
  });
});
