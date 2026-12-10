import { describe, expect, it } from "vitest";
import { chestCoins, chests, lessonChest, openChest, RULES_CHESTS, unitChest } from "./chests";
import { derive } from "./derive";
import { eventId, instant, parseLocalDay, type EventBody, type ProgressEvent } from "./events";
import { isBoosted, lessonReward, RULES } from "./rewards";

const day = parseLocalDay("2026-12-10");
let n = 0;
const ev = (body: EventBody, at = ++n): ProgressEvent => ({ ...body, id: eventId(`e${String(at).padStart(4, "0")}`), day, at: instant(at) });
const lesson = (perfect: boolean, combo = 0) =>
  ev({ type: "lesson_done", lesson: "u/l1", xp: RULES.LESSON_XP, perfect, combo }) as Extract<ProgressEvent, { type: "lesson_done" }>;

describe("cofres", () => {
  it("el premio sale de la tabla y es estable para la misma semilla", () => {
    for (const seed of ["a", "b", "c", "e0001", "u_a1_01"]) {
      expect(RULES_CHESTS.COINS).toContain(chestCoins(seed));
      expect(chestCoins(seed)).toBe(chestCoins(seed));
    }
    expect(new Set(Array.from({ length: 50 }, (_, i) => chestCoins(`s${i}`))).size).toBeGreaterThan(1);
  });

  it("solo una lección perfecta abre un cofre, sembrado con el id de su evento", () => {
    const p = lesson(true);
    expect(lessonChest(p)).toBe(chestCoins(p.id));
    expect(lessonChest(lesson(false))).toBeNull();
  });

  it("el cofre de una lección perfecta suma sus monedas al saldo", () => {
    const p = lesson(true);
    const { coins } = derive([p, lesson(false)], day, instant(1e6));
    expect(coins).toBe(RULES.LESSON_COINS * 2 + RULES.PERFECT_COINS + lessonChest(p)!);
  });

  it("el cofre del camino espera a que la unidad esté hecha, sin contar las saltadas", () => {
    const u = (statuses: string[]) => ({ id: "u1", lessons: statuses.map((status) => ({ kind: "lesson" as const, status: status as never })) });
    expect(unitChest(u(["done", "open"]), new Map())).toEqual({ status: "locked", coins: null });
    expect(unitChest(u(["done", "done"]), new Map())).toEqual({ status: "ready", coins: null });
    expect(unitChest(u(["skipped", "skipped"]), new Map())).toEqual({ status: "locked", coins: null });
    expect(unitChest(u(["done", "done"]), new Map([["unit:u1", 20]]))).toEqual({ status: "opened", coins: 20 });
    // Las opcionales (maestría, repaso) no hacen falta.
    const optional = { id: "u1", lessons: [{ kind: "lesson" as const, status: "done" as const }, { kind: "mastery" as const, status: "open" as const }] };
    expect(unitChest(optional, new Map()).status).toBe("ready");
    // Hecha una y saltado el resto (prueba de nivel o salto): ya no se pueden hacer, así que el cofre se abre.
    expect(unitChest(u(["done", "skipped"]), new Map()).status).toBe("ready");
    // Sin ninguna obligatoria hecha no hay cofre; el salto de unidad (opcional) no cuenta.
    expect(unitChest({ id: "u1", lessons: [{ kind: "jump_test", status: "done" }] }, new Map()).status).toBe("locked");
  });

  it("abrir un cofre del camino congela el premio en el evento; cuenta el primero y nunca más del máximo", () => {
    const body = openChest("u1", "semilla");
    expect(body).toEqual({ type: "chest_open", chest: "unit:u1", coins: chestCoins("semilla") });
    const done = (unit: string) => ev({ type: "lesson_done", lesson: `${unit}/l1`, xp: RULES.LESSON_XP, perfect: false, combo: 0 });
    const lessons = [done("u1"), done("u2"), done("u3")];
    const first = ev({ type: "chest_open", chest: "unit:u1", coins: 20 });
    const twice = ev({ type: "chest_open", chest: "unit:u1", coins: 30 });
    const greedy = ev({ type: "chest_open", chest: "unit:u2", coins: Math.max(...RULES_CHESTS.COINS) + 1 });
    const offTable = ev({ type: "chest_open", chest: "unit:u3", coins: 7 });
    const unknown = ev({ type: "chest_open", chest: "unit:fantasma", coins: 20 });
    const { opened, valid } = chests([twice, greedy, ...lessons, offTable, unknown, first]);
    expect([...valid]).toEqual([first.id]);
    expect(opened).toEqual(new Map([["unit:u1", 20]]));
    const state = derive([first, twice, greedy, offTable, unknown, ...lessons], day, instant(1e6));
    expect(state.coins).toBe(RULES.LESSON_COINS * 3 + 20);
    expect(state.chestsOpened.get("unit:u1")).toBe(20);
  });
});

describe("recompensa de una lección", () => {
  it("el potenciador vale para las lecciones terminadas dentro de su ventana, no antes ni después", () => {
    const boost = ev({ type: "spend", item: "xp_boost", coins: RULES.PRICES.xp_boost }, 1000);
    const { boosts } = derive([...Array.from({ length: 4 }, () => lesson(false)), boost], day, instant(1e6));
    expect(boosts.map((b) => b.id)).toEqual([boost.id]);
    expect(isBoosted(instant(999), boosts)).toBe(false);
    expect(isBoosted(instant(1000), boosts)).toBe(true);
    expect(isBoosted(instant(1000 + RULES.BOOST_MS), boosts)).toBe(false);
  });

  it("desglosa la base, el bonus de lección perfecta, el de combo y el potenciador", () => {
    const l = { xp: RULES.LESSON_XP, perfect: true, combo: 10 };
    expect(lessonReward(l, false)).toEqual({
      base: RULES.LESSON_XP,
      perfect: RULES.PERFECT_XP,
      combo: 5,
      multiplier: 1,
      xp: RULES.LESSON_XP + RULES.PERFECT_XP + 5,
      coins: RULES.LESSON_COINS + RULES.PERFECT_COINS,
    });
    expect(lessonReward({ ...l, perfect: false, combo: 4 }, true)).toMatchObject({ perfect: 0, combo: 0, multiplier: 2, xp: RULES.LESSON_XP * 2 });
    expect(lessonReward({ ...l, combo: 5 }, false).combo).toBe(2);
  });
});
