import { describe, expect, it } from "vitest";
import { derive } from "./derive";
import { addDays, eventId, instant, parseLocalDay, type LocalDay, type ProgressEvent } from "./events";
import { badgeFor, claimQuest, dailyQuests, QUESTS, RULES_QUESTS } from "./quests";

const day = parseLocalDay;
const noon = (d: string) => instant(Date.parse(`${d}T12:00:00Z`));
let n = 0;
const id = () => eventId(`e${++n}`);
const lesson = (d: string, o: { perfect?: boolean; combo?: number } = {}): ProgressEvent => ({
  id: id(), day: day(d), at: noon(d), type: "lesson_done", lesson: "u/l1", xp: 10, perfect: o.perfect ?? false, combo: o.combo ?? 0,
});
const answer = (d: string, verdict: "correct" | "typo" | "wrong"): ProgressEvent => ({
  id: id(), day: day(d), at: noon(d), type: "answer", verdict, words: [], tags: [],
});
/** Un reclamo registrado el día `on` (puede ser después del día de la misión, al sincronizar). */
const claim = (questDay: string, quest: string, on = questDay, coins?: number): ProgressEvent => {
  const q = QUESTS.find((x) => x.id === quest)!;
  const body = claimQuest(day(questDay), q);
  return { id: id(), day: day(on), at: noon(on), ...body, coins: coins ?? body.coins };
};
const firstWith = (kind: string, minTarget = 1) => {
  for (let d = day("2026-12-01"); ; d = addDays(d, 1)) {
    const q = dailyQuests(d).find((x) => x.kind === kind && x.target >= minTarget);
    if (q) return { d, q };
  }
};
const at = (d: LocalDay) => derive([], d, noon(d));

describe("dailyQuests", () => {
  it("da tres misiones de tipos distintos, de fácil a difícil, y siempre las mismas para el mismo día", () => {
    const seen = new Set<string>();
    for (let d = day("2026-01-01"); d < "2027-01-01"; d = addDays(d, 1)) {
      const qs = dailyQuests(d);
      expect(qs).toHaveLength(3);
      expect(new Set(qs.map((q) => q.kind)).size).toBe(3);
      expect(qs.map((q) => q.coins)).toEqual([...qs.map((q) => q.coins)].sort((a, b) => a - b));
      expect(dailyQuests(day(d))).toEqual(qs);
      for (const q of qs) seen.add(q.id);
    }
    // En un año sale cada misión del catálogo.
    expect([...seen].sort()).toEqual(QUESTS.map((q) => q.id).sort());
  });

  it("cambian de un día a otro", () => {
    const week = Array.from({ length: 7 }, (_, i) => JSON.stringify(dailyQuests(addDays(day("2026-12-01"), i))));
    expect(new Set(week).size).toBeGreaterThan(1);
  });
});

describe("progreso y reclamo", () => {
  it("cuenta lo practicado el día de la misión, aunque llegue después", () => {
    const { d, q } = firstWith("correct");
    const log = [
      ...Array.from({ length: q.target - 1 }, () => answer(d, "correct")),
      answer(d, "typo"),
      answer(d, "wrong"),
      answer(addDays(d, -1), "correct"),
    ];
    const today = derive(log, d, noon(d)).quests.find((x) => x.id === q.id)!;
    expect(today).toMatchObject({ progress: q.target, done: true, claimed: false });
    // Al día siguiente las misiones de ayer no cuentan lo de hoy.
    const next = derive([answer(addDays(d, 1), "correct")], d, noon(d)).quests.find((x) => x.id === q.id)!;
    expect(next).toMatchObject({ progress: 0, done: false });
  });

  it("la combo es la mejor del día y la lección perfecta cuenta una vez cada una", () => {
    const c = firstWith("combo");
    expect(derive([lesson(c.d, { combo: c.q.target - 1 }), lesson(c.d, { combo: c.q.target + 3 })], c.d, noon(c.d)).quests.find((x) => x.id === c.q.id))
      .toMatchObject({ progress: c.q.target, done: true });
    const p = firstWith("perfect");
    expect(derive([lesson(p.d), lesson(p.d, { perfect: true })], p.d, noon(p.d)).quests.find((x) => x.id === p.q.id))
      .toMatchObject({ progress: 1, done: true });
  });

  it("reclamar una misión hecha da sus monedas una sola vez", () => {
    const { d, q } = firstWith("lessons");
    const lessons = Array.from({ length: q.target }, () => lesson(d));
    const base = derive(lessons, d, noon(d)).coins;
    const once = derive([...lessons, claim(d, q.id)], d, noon(d));
    expect(once.coins).toBe(base + q.coins);
    expect(once.quests.find((x) => x.id === q.id)).toMatchObject({ done: true, claimed: true });
    expect(derive([...lessons, claim(d, q.id), claim(d, q.id)], d, noon(d)).coins).toBe(base + q.coins);
  });

  it("entre dos reclamos de la misma misión vale el primero en orden canónico, llegue como llegue", () => {
    const { d, q } = firstWith("lessons");
    const lessons = Array.from({ length: q.target }, () => lesson(d));
    const early = claim(d, q.id, d, 1);
    const late = claim(d, q.id, addDays(d, 1));
    const base = derive(lessons, d, noon(d)).coins;
    expect(derive([...lessons, late, early], addDays(d, 1), noon(addDays(d, 1))).coins).toBe(base + 1);
    expect(derive([...lessons, early, late], addDays(d, 1), noon(addDays(d, 1))).coins).toBe(base + 1);
  });

  it("un reclamo sin la misión hecha, de una misión que no tocaba ese día, anterior a ella o con más premio no da nada", () => {
    const { d, q } = firstWith("lessons", 2);
    const lessons = Array.from({ length: q.target }, () => lesson(d));
    const base = derive(lessons, d, noon(d)).coins;
    const other = QUESTS.find((x) => !dailyQuests(d).some((y) => y.id === x.id))!;
    const early = claim(d, q.id, addDays(d, -1));
    expect(derive([lesson(d), ...lessons.slice(1, -1), claim(d, q.id)], d, noon(d)).coins).toBe(derive([lesson(d), ...lessons.slice(1, -1)], d, noon(d)).coins);
    expect(derive([...lessons, claim(d, other.id)], d, noon(d)).coins).toBe(base);
    expect(derive([...lessons, early], d, noon(d)).coins).toBe(base);
    expect(derive([...lessons, claim(d, q.id, d, q.coins + 1)], d, noon(d)).coins).toBe(base);
  });

  it("se puede reclamar días después (sin red) y las monedas sirven para gastar", () => {
    const { d, q } = firstWith("lessons");
    const later = addDays(d, 3);
    const log = [...Array.from({ length: q.target }, () => lesson(d)), claim(d, q.id, later)];
    expect(derive(log, later, noon(later)).coins).toBe(derive(log.slice(0, -1), later, noon(later)).coins + q.coins);
  });
});

describe("reto mensual", () => {
  it("cuenta las misiones hechas del mes y da su insignia al llegar a la meta", () => {
    const month = "2026-11";
    const log: ProgressEvent[] = [];
    let done = 0;
    for (let d = day(`${month}-01`); d.startsWith(month) && done < RULES_QUESTS.MONTHLY_TARGET; d = addDays(d, 1)) {
      // Tres lecciones perfectas con combo 10 y 20 aciertos completan cualquier misión del día.
      log.push(...Array.from({ length: 3 }, () => lesson(d, { perfect: true, combo: 10 })));
      log.push(...Array.from({ length: 20 }, () => answer(d, "correct")));
      done += 3;
    }
    const before = derive(log.slice(0, -23), day("2026-11-30"), noon("2026-11-30"));
    expect(before.badges).toEqual([]);
    const after = derive(log, day("2026-11-30"), noon("2026-11-30"));
    expect(after.month).toMatchObject({ month, done: RULES_QUESTS.MONTHLY_TARGET, target: RULES_QUESTS.MONTHLY_TARGET, badge: badgeFor(month) });
    expect(after.badges).toEqual([badgeFor(month)]);
    // En diciembre el reto empieza de cero; la insignia de noviembre se queda.
    const dec = derive(log, day("2026-12-01"), noon("2026-12-01"));
    expect(dec.month).toMatchObject({ month: "2026-12", done: 0 });
    expect(dec.badges).toEqual([badgeFor(month)]);
  });

  it("cada mes tiene su insignia", () => {
    const names = Array.from({ length: 12 }, (_, i) => badgeFor(`2026-${String(i + 1).padStart(2, "0")}`).name);
    expect(new Set(names).size).toBe(12);
    expect(at(day("2026-12-09")).month).toMatchObject({ month: "2026-12", done: 0 });
  });
});
