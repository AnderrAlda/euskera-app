import { describe, expect, it } from "vitest";
import { parseLocalDay } from "./events";
import { PAIR_RULES, pairWeek, sharedStreak } from "./pair";

const days = (...ds: string[]) => new Set(ds.map(parseLocalDay));
const day = parseLocalDay;
const SINCE = day("2026-12-01");

describe("sharedStreak", () => {
  it("sube cuando los dos practican el mismo día", () => {
    expect(sharedStreak(days(), days(), SINCE, day("2026-12-10"))).toBe(0);
    expect(sharedStreak(days("2026-12-10"), days(), SINCE, day("2026-12-10"))).toBe(0);
    expect(sharedStreak(days("2026-12-10"), days("2026-12-10"), SINCE, day("2026-12-10"))).toBe(1);
    expect(sharedStreak(days("2026-12-09", "2026-12-10"), days("2026-12-09", "2026-12-10"), SINCE, day("2026-12-10"))).toBe(2);
  });

  it("sigue viva hasta que acaba el día: si hoy aún falta alguno, cuenta hasta ayer", () => {
    const both = days("2026-12-08", "2026-12-09");
    expect(sharedStreak(new Set([...both, day("2026-12-10")]), both, SINCE, day("2026-12-10"))).toBe(2);
    expect(sharedStreak(both, both, SINCE, day("2026-12-11"))).toBe(0);
  });

  it("se corta un día en que solo practica uno", () => {
    const ane = days("2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10");
    const jon = days("2026-12-07", "2026-12-09", "2026-12-10");
    expect(sharedStreak(ane, jon, SINCE, day("2026-12-10"))).toBe(2);
  });

  it("no cuenta días anteriores a la pareja ni días futuros", () => {
    const both = days("2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03");
    expect(sharedStreak(both, both, SINCE, day("2026-12-02"))).toBe(2);
  });
});

describe("pairWeek", () => {
  it("suma los días de práctica de los dos de lunes a domingo, hasta hoy", () => {
    const ane = days("2026-12-06", "2026-12-07", "2026-12-08", "2026-12-13");
    const jon = days("2026-12-07", "2026-12-14");
    expect(pairWeek(ane, jon, SINCE, day("2026-12-10"))).toEqual({ week: "2026-12-07", mine: 2, theirs: 1, total: 3, goal: PAIR_RULES.WEEK_GOAL, done: false });
  });

  it("se completa entre los dos al llegar a la meta", () => {
    const week = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"];
    const r = pairWeek(days(...week), days(...week), SINCE, day("2026-12-13"));
    expect(r).toMatchObject({ total: 10, done: true });
    expect(PAIR_RULES.WEEK_GOAL).toBe(10);
  });

  it("no cuenta días anteriores a la pareja", () => {
    const ane = days("2026-12-07", "2026-12-08", "2026-12-09");
    expect(pairWeek(ane, ane, day("2026-12-09"), day("2026-12-10"))).toMatchObject({ mine: 1, theirs: 1, total: 2 });
  });
});
