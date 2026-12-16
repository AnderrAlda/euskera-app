import { describe, expect, it } from "vitest";
import { derive } from "./derive";
import { yearSummary } from "./year";
import { eventId, instant, parseLocalDay, type ProgressEvent } from "./events";

const noon = (d: string) => instant(Date.parse(`${d}T12:00:00Z`));
const at = (id: string, d: string) => ({ id: eventId(id), day: parseLocalDay(d), at: noon(d) });
const lesson = (id: string, d: string, xp = 10): ProgressEvent => ({ ...at(id, d), type: "lesson_done", lesson: `l_${id}`, xp, perfect: false, combo: 0 });
const answer = (id: string, d: string, words: string[], verdict: "correct" | "wrong" = "correct"): ProgressEvent =>
  ({ ...at(id, d), type: "answer", verdict, words, tags: [] }) as ProgressEvent;

const today = parseLocalDay("2026-12-16");
const now = noon("2026-12-16");

describe("yearSummary (P53)", () => {
  it("cuenta solo lo del año pedido", () => {
    const log = [
      lesson("a", "2025-12-31"),
      lesson("b", "2026-01-01"),
      lesson("c", "2026-01-02"),
      lesson("d", "2026-03-10"),
      answer("e", "2025-12-31", ["kaixo"]),
      answer("f", "2026-01-01", ["Kaixo", "agur"]),
      answer("g", "2026-01-02", ["kaixo", "bai"]),
      answer("h", "2026-01-02", ["ez"], "wrong"),
    ];
    expect(yearSummary(log, 2026, today)).toEqual({
      year: 2026,
      xp: derive(log.slice(1, 4), today, now).xp,
      lessons: 3,
      days: 3,
      words: 3,
      bestStreak: 2,
    });
  });

  it("un año sin práctica da ceros", () => {
    expect(yearSummary([lesson("a", "2025-05-05")], 2026, today)).toEqual({ year: 2026, xp: 0, lessons: 0, days: 0, words: 0, bestStreak: 0 });
  });

  it("la Bidea más larga no se corta por un día guardado por un Aterkia, como la racha", () => {
    const rich = Array.from({ length: 15 }, (_, i) => lesson(`r${i}`, "2026-12-10"));
    const shield: ProgressEvent = { ...at("s", "2026-12-10"), at: instant(noon("2026-12-10") + 60_000), type: "spend", item: "shield", coins: 100 };
    const log = [...rich, shield, ...["11", "12", "14", "15", "16"].map((d) => lesson(`d${d}`, `2026-12-${d}`))];
    expect(derive(log, today, now).streak).toBe(6);
    expect(yearSummary(log, 2026, today).bestStreak).toBe(6);
  });

  it("un Aterkia pagado con monedas compradas antes de un reinicio (P68) también guarda la Bidea", () => {
    const paid: ProgressEvent = { ...at("p", "2026-12-01"), type: "coin_purchase", pack: "coins_small", coins: 200, transaction: "t1" };
    const reset = { ...at("r", "2026-12-02"), type: "reset" } as ProgressEvent;
    const shield: ProgressEvent = { ...at("s", "2026-12-10"), at: instant(noon("2026-12-10") + 60_000), type: "spend", item: "shield", coins: 100 };
    const log = [paid, reset, lesson("a", "2026-12-10"), shield, ...["11", "12", "14", "15", "16"].map((d) => lesson(`d${d}`, `2026-12-${d}`))];
    expect(derive(log, today, now).streak).toBe(6);
    expect(yearSummary(log, 2026, today).bestStreak).toBe(6);
  });

  it("lo anterior a un reinicio no cuenta", () => {
    const log = [lesson("a", "2026-01-01"), { ...at("r", "2026-02-01"), type: "reset" } as ProgressEvent, lesson("b", "2026-02-02")];
    expect(yearSummary(log, 2026, today)).toEqual({ year: 2026, xp: derive([log[2]], today, now).xp, lessons: 1, days: 1, words: 0, bestStreak: 1 });
  });
});
