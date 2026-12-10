import { describe, expect, it } from "vitest";
import { derive } from "./derive";
import { eventId, instant, parseLocalDay, sinceReset, type EventBody, type ProgressEvent } from "./events";

const day = parseLocalDay("2026-12-10");
const ev = (id: string, at: number, body: EventBody): ProgressEvent => ({ ...body, id: eventId(id), day, at: instant(at) });
const lesson = (id: string, at: number) => ev(id, at, { type: "lesson_done", lesson: `u/${id}`, xp: 10, perfect: false, combo: 0 });
const reset = (id: string, at: number) => ev(id, at, { type: "reset" });

describe("reiniciar el progreso (P43)", () => {
  it("sin reinicio no quita nada", () => {
    const log = [lesson("a", 1), lesson("b", 2)];
    expect(sinceReset(log)).toEqual(log);
  });

  it("deja solo lo posterior al último reinicio, sea cual sea el orden del registro", () => {
    const log = [lesson("d", 40), reset("r2", 30), lesson("a", 10), reset("r1", 20), lesson("c", 35), lesson("b", 25)];
    expect(sinceReset(log).map((e) => e.id)).toEqual(["d", "c"]);
  });

  it("a igualdad de instante decide el id, como en la prueba de nivel", () => {
    const log = [lesson("a", 10), reset("m", 10), lesson("z", 10)];
    expect(sinceReset(log).map((e) => e.id)).toEqual(["z"]);
  });

  it("derive parte de cero tras el reinicio y cuenta lo que viene después", () => {
    const placement = ev("p", 5, { type: "placement", cefr: "A2", unit: "u_a2_01" });
    const before = derive([placement, lesson("a", 10), lesson("b", 20)], day, instant(100));
    expect(before.xp).toBeGreaterThan(0);
    expect(before.placement).not.toBeNull();
    const after = derive([placement, lesson("a", 10), lesson("b", 20), reset("r", 30)], day, instant(100));
    expect(after.xp).toBe(0);
    expect(after.coins).toBe(0);
    expect(after.lessonsDone.size).toBe(0);
    expect(after.placement).toBeNull();
    expect(after.srs.size).toBe(0);
    const again = derive([placement, lesson("a", 10), reset("r", 30), lesson("c", 40)], day, instant(100));
    expect([...again.lessonsDone]).toEqual(["u/c"]);
  });
});
