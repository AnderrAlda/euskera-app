import { describe, expect, it } from "vitest";
import { derive } from "./derive";
import { eventId, instant, parseLocalDay, type ProgressEvent } from "./events";
import { ELITE_TIER, LEAGUE_RULES, rankGroup, settleGroup, weeklyXp, weekOf } from "./leagues";
import { RULES } from "./rewards";

const day = parseLocalDay;
const noon = (d: string, min = 0) => instant(Date.parse(`${d}T12:00:00Z`) + min * 60_000);
const lesson = (id: string, d: string, xp = 10, min = 0): ProgressEvent => ({
  id: eventId(id), day: day(d), at: noon(d, min), type: "lesson_done", lesson: `u/${id}`, xp, perfect: false, combo: 0,
});
const boost = (id: string, d: string, coins: number = RULES.PRICES.xp_boost): ProgressEvent => ({
  id: eventId(id), day: day(d), at: noon(d, -1), type: "spend", item: "xp_boost", coins,
});
const reset = (id: string, d: string): ProgressEvent => ({ id: eventId(id), day: day(d), at: noon(d, -30), type: "reset" });
const MON = day("2026-12-07");

describe("weekOf", () => {
  it("da el lunes de la semana, de lunes a domingo", () => {
    expect(weekOf(day("2026-12-07"))).toBe("2026-12-07");
    expect(weekOf(day("2026-12-13"))).toBe("2026-12-07");
    expect(weekOf(day("2026-12-14"))).toBe("2026-12-14");
    expect(weekOf(day("2027-01-01"))).toBe("2026-12-28");
  });
});

describe("weeklyXp", () => {
  it("suma solo las lecciones de la semana", () => {
    const log = [lesson("a", "2026-12-06"), lesson("b", "2026-12-07"), lesson("c", "2026-12-13"), lesson("d", "2026-12-14")];
    expect(weeklyXp(log, MON)).toBe(20);
  });

  it("no cuenta duplicados ni lo anterior a un reinicio", () => {
    const log = [lesson("a", "2026-12-08"), lesson("a", "2026-12-08"), lesson("b", "2026-12-09", 10, -60), reset("r", "2026-12-09"), lesson("c", "2026-12-10")];
    expect(weeklyXp(log, MON)).toBe(10);
  });

  it("dobla con un potenciador, también el del domingo anterior, sin acumularlos", () => {
    const sunday = { ...boost("x", "2026-12-06"), at: instant(Date.parse("2026-12-06T23:55:00Z")) };
    const early = { ...lesson("a", "2026-12-07"), at: instant(Date.parse("2026-12-07T00:05:00Z")) };
    expect(weeklyXp([sunday, early, lesson("b", "2026-12-08")], MON)).toBe(30);
    expect(weeklyXp([boost("y", "2026-12-09"), boost("z", "2026-12-09"), lesson("c", "2026-12-09")], MON)).toBe(20);
  });

  it("no comprueba el saldo: un potenciador sin monedas, que derive anula, aquí cuenta", () => {
    const poor = [boost("x", "2026-12-09"), lesson("c", "2026-12-09")];
    expect(weeklyXp(poor, MON)).toBe(20);
    expect(derive(poor, day("2026-12-09"), noon("2026-12-09")).xp).toBe(10);
  });

  it("acota lo que declara el cliente: un evento roto o inflado no rompe ni gana la liga", () => {
    const bad = (id: string, body: Record<string, unknown>) => ({ ...lesson(id, "2026-12-08"), ...body }) as unknown as ProgressEvent;
    const log = [bad("a", { xp: "abc" }), bad("b", { xp: undefined, combo: null }), bad("c", { xp: -5 }), bad("d", { xp: 1e12, combo: 1e12, perfect: "sí" })];
    const xp = weeklyXp(log, MON);
    expect(Number.isInteger(xp)).toBe(true);
    expect(xp).toBe(RULES.LESSON_XP + RULES.COMBO_XP[0].xp);
  });

  it("cuenta como mucho MAX_LESSONS_PER_DAY lecciones al día", () => {
    const many = Array.from({ length: LEAGUE_RULES.MAX_LESSONS_PER_DAY + 5 }, (_, i) => lesson(`m${i}`, "2026-12-08", 10, i));
    expect(weeklyXp([...many, lesson("x", "2026-12-09")], MON)).toBe((LEAGUE_RULES.MAX_LESSONS_PER_DAY + 1) * 10);
  });

  it("todas las semanas suman la XP total de derive", () => {
    const log = [...["a", "b", "c", "d"].map((id, i) => lesson(id, "2026-12-01", 10, i)), boost("x", "2026-12-09"), lesson("e", "2026-12-09"), lesson("f", "2026-12-15")];
    const weeks = ["2026-11-30", "2026-12-07", "2026-12-14"].map((w) => weeklyXp(log, day(w)));
    expect(weeks.reduce((a, b) => a + b)).toBe(derive(log, day("2026-12-20"), noon("2026-12-20")).xp);
  });
});

const group = (n: number, xp = (i: number) => (n - i) * 10) => Array.from({ length: n }, (_, i) => ({ user: `u${String(i).padStart(2, "0")}`, xp: xp(i) }));

describe("rankGroup", () => {
  it("ordena por XP y a igualdad por id, sin depender del orden de entrada", () => {
    const r = rankGroup([{ user: "b", xp: 5 }, { user: "c", xp: 9 }, { user: "a", xp: 5 }]);
    expect(r.map((x) => [x.user, x.rank])).toEqual([["c", 1], ["a", 2], ["b", 3]]);
  });
});

describe("settleGroup", () => {
  const moves = (o: ReturnType<typeof settleGroup>, tier: number) => o.map((x) => x.next - tier);

  it("en un grupo lleno suben los 7 primeros y bajan los 5 últimos", () => {
    const m = moves(settleGroup(group(LEAGUE_RULES.GROUP_SIZE), 2), 2);
    expect(m.filter((x) => x === 1)).toHaveLength(7);
    expect(m.slice(0, 7).every((x) => x === 1)).toBe(true);
    expect(m.slice(-5).every((x) => x === -1)).toBe(true);
    expect(m.filter((x) => x === 0)).toHaveLength(18);
  });

  it("en un grupo pequeño nadie que habría subido baja", () => {
    expect(moves(settleGroup(group(9), 1), 1)).toEqual([1, 1, 1, 1, 1, 1, 1, -1, -1]);
    expect(moves(settleGroup(group(4), 1), 1)).toEqual([1, 1, 1, 1]);
  });

  it("quien no ganó XP ni sube ni se queda", () => {
    expect(moves(settleGroup(group(3, (i) => (i === 2 ? 0 : 10)), 1), 1)).toEqual([1, 1, -1]);
    expect(moves(settleGroup(group(2, () => 0), 0), 0)).toEqual([0, 0]);
  });

  it("de la liga 0 no se baja; desde la más alta suben 3 al torneo; del torneo no se sube", () => {
    expect(settleGroup(group(30), 0).every((x) => x.next >= 0)).toBe(true);
    const top = settleGroup(group(30), ELITE_TIER - 1);
    expect(top.filter((x) => x.next === ELITE_TIER).map((x) => x.rank)).toEqual([1, 2, 3]);
    expect(settleGroup(group(30), ELITE_TIER).every((x) => x.next <= ELITE_TIER)).toBe(true);
    expect(settleGroup(group(30), ELITE_TIER).filter((x) => x.next < ELITE_TIER)).toHaveLength(5);
  });
});
