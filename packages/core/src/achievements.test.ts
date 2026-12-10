import { describe, expect, it } from "vitest";
import { achievements, ACHIEVEMENTS, bestStreak, levelScore, type PathLike } from "./achievements";
import { derive } from "./derive";
import { eventId, instant, parseLocalDay, type ProgressEvent } from "./events";
import { RULES } from "./rewards";

let n = 0;
const lesson = (day: string, perfect = false): ProgressEvent => ({
  type: "lesson_done", lesson: "u/l1", xp: RULES.LESSON_XP, perfect, combo: 0,
  id: eventId(`e${String(++n).padStart(4, "0")}`), day: parseLocalDay(day), at: instant(n),
});
const stats = { lessons: 0, perfect: 0, xp: 0, bestStreak: 0 };
const family = (id: string, s: Partial<typeof stats>) => achievements({ ...stats, ...s }).find((a) => a.id === id)!;

describe("logros", () => {
  it("cada familia tiene umbrales crecientes y nombres distintos", () => {
    for (const a of ACHIEVEMENTS) {
      const at = a.tiers.map((t) => t.at);
      expect(at).toEqual([...at].sort((x, y) => x - y));
      expect(new Set(at).size).toBe(at.length);
    }
    const names = ACHIEVEMENTS.flatMap((a) => a.tiers.map((t) => t.name));
    expect(new Set(names).size).toBe(names.length);
  });

  it("una insignia se gana justo al llegar al umbral, no antes", () => {
    const [first, second] = ACHIEVEMENTS.find((a) => a.id === "lessons")!.tiers;
    expect(family("lessons", { lessons: first.at - 1 }).earned).toEqual([]);
    expect(family("lessons", { lessons: first.at }).earned).toEqual([first]);
    expect(family("lessons", { lessons: first.at }).next).toEqual(second);
    expect(family("lessons", { lessons: second.at - 1 }).earned).toEqual([first]);
    expect(family("lessons", { lessons: second.at }).earned).toEqual([first, second]);
  });

  it("pasado el último umbral no queda siguiente", () => {
    const tiers = ACHIEVEMENTS.find((a) => a.id === "xp")!.tiers;
    const last = family("xp", { xp: tiers.at(-1)!.at + 5 });
    expect(last.earned).toEqual(tiers);
    expect(last.next).toBeNull();
    expect(last.value).toBe(tiers.at(-1)!.at + 5);
  });

  it("la mejor racha es la serie más larga de días seguidos con lección, aunque ya se haya roto", () => {
    const today = parseLocalDay("2026-12-10");
    expect(bestStreak([], today)).toBe(0);
    const days = ["2026-11-01", "2026-11-02", "2026-11-02", "2026-11-03", "2026-11-10", "2026-11-11"];
    expect(bestStreak(days.reverse().map((d) => lesson(d)) as never, today)).toBe(3);
    // Cruza el cambio de mes.
    expect(bestStreak(["2026-11-30", "2026-12-01"].map((d) => lesson(d)) as never, today)).toBe(2);
    // Los días futuros (reloj adelantado) no cuentan.
    expect(bestStreak(["2026-12-10", "2026-12-11", "2026-12-12"].map((d) => lesson(d)) as never, today)).toBe(1);
  });

  it("la mejor racha nunca es menor que la viva, que un protector puede sostener", () => {
    const shield: ProgressEvent = { type: "spend", item: "shield", coins: RULES.PRICES.shield, id: eventId("s0"), day: parseLocalDay("2026-11-30"), at: instant(0) };
    const perfect = ["2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29"].map((d) => lesson(d, true));
    const log = [...perfect, shield, lesson("2026-12-01"), lesson("2026-12-02")];
    const got = derive(log, parseLocalDay("2026-12-02"), instant(1e9));
    expect(got.streak).toBeGreaterThan(bestStreak(log.filter((e) => e.type === "lesson_done") as never, parseLocalDay("2026-12-02")));
    expect(got.achievements.find((a) => a.id === "streak")!.value).toBe(got.streak);
  });

  it("derive cuenta lecciones, perfectas, XP y mejor racha del registro", () => {
    const log = [lesson("2026-12-01", true), lesson("2026-12-02"), lesson("2026-12-05", true)];
    const { achievements: got, xp } = derive([...log, log[0]], parseLocalDay("2026-12-10"), instant(1e9));
    const value = (id: string) => got.find((a) => a.id === id)!.value;
    expect([value("lessons"), value("perfect"), value("streak"), value("xp")]).toEqual([3, 2, 2, xp]);
  });
});

const section = (cefr: PathLike[number]["cefr"], ...statuses: string[]) => ({
  cefr,
  units: statuses.length ? [{ lessons: statuses.map((status) => ({ kind: "lesson" as const, status: status as never })) }] : [],
});

describe("puntuación de nivel", () => {
  it("sin nada hecho: 0, A1", () => {
    expect(levelScore([section("A1", "open", "locked"), section("A2"), section("B1"), section("B2")], null)).toEqual({ score: 0, cefr: "A1" });
  });

  it("dentro de un nivel, la puntuación avanza con lo obligatorio hecho o saltado", () => {
    const path = [section("A1", "done", "skipped", "open", "locked"), section("A2"), section("B1"), section("B2")];
    expect(levelScore(path, null)).toEqual({ score: 50, cefr: "A1" });
  });

  it("lo opcional (maestría, repaso, salto) no cuenta", () => {
    const path = [section("A1", "done", "open"), section("A2"), section("B1"), section("B2")];
    path[0].units[0].lessons.push({ kind: "mastery" as never, status: "open" as never });
    expect(levelScore(path, null)).toEqual({ score: 50, cefr: "A1" });
  });

  it("con un nivel dominado, el orientativo es el siguiente (como la prueba de nivel) y la banda sube 100", () => {
    const path = [section("A1", "done", "done"), section("A2", "done", "open", "locked", "locked"), section("B1"), section("B2")];
    expect(levelScore(path, null)).toEqual({ score: 125, cefr: "A2" });
    expect(levelScore([section("A1", "done"), section("A2"), section("B1"), section("B2")], null)).toEqual({ score: 100, cefr: "A2" });
  });

  it("la prueba de nivel pone el suelo, aunque el paquete aún no tenga unidades de ese nivel", () => {
    const path = [section("A1", "done", "open"), section("A2"), section("B1"), section("B2")];
    expect(levelScore(path, "A2")).toEqual({ score: 100, cefr: "A2" });
    expect(levelScore(path, "A1")).toEqual({ score: 50, cefr: "A1" });
    const a2 = [section("A1", "done", "open"), section("A2", "done", "open", "locked", "locked"), section("B1"), section("B2")];
    expect(levelScore(a2, "A2")).toEqual({ score: 125, cefr: "A2" });
  });

  it("con el suelo en un nivel ya cubierto, la puntuación no pasa a la banda siguiente", () => {
    const path = [section("A1", "open"), section("A2", "done", "done"), section("B1"), section("B2")];
    expect(levelScore(path, "A2")).toEqual({ score: 199, cefr: "A2" });
  });

  it("con todo B2 hecho: 400, B2", () => {
    expect(levelScore([section("A1", "done"), section("A2", "done"), section("B1", "done"), section("B2", "done")], null)).toEqual({ score: 400, cefr: "B2" });
  });
});
