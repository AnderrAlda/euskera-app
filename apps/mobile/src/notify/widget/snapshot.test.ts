import { describe, expect, it } from "vitest";
import { derive, eventId, instant, type LocalDay, type ProgressEvent } from "@euskera/core";
import { dayAfter, widgetProps, widgetTimeline } from "./snapshot";

describe("widgetProps (P65)", () => {
  it("dice la racha, la meta de hoy y lo que falta", () => {
    const p = widgetProps({ streak: 6, todayXp: 12, goal: 20 }, null);
    expect(p).toMatchObject({ streak: "6", streakLabel: "Bidea · 6 días", goal: "12 / 20 urrats", status: "Faltan 8 urrats", done: false, mascot: null });
    expect(p.progress).toBeCloseTo(0.6);
    expect(p.label).toBe("Bidea: 6 días. Meta del día: 12 de 20 urrats. Faltan 8 urrats.");
  });

  it("con la meta cumplida no pide más y la barra no pasa del final", () => {
    const p = widgetProps({ streak: 1, todayXp: 35, goal: 20 }, "file:///w/pottok.png");
    expect(p).toMatchObject({ streakLabel: "Bidea · 1 día", status: "Meta cumplida", done: true, progress: 1, mascot: "file:///w/pottok.png" });
  });

  it("sin racha anima a empezar, sin culpa", () => {
    const p = widgetProps({ streak: 0, todayXp: 0, goal: 10 }, null);
    expect(p.streakLabel).toBe("Bidea · 0 días");
    expect(p.status).toBe("Una lección y empieza");
    expect(p.progress).toBe(0);
  });
});

describe("widgetTimeline (P65)", () => {
  it("muestra hoy y, a medianoche, el día siguiente sin XP", () => {
    const now = new Date(2026, 11, 16, 18, 30);
    const today = { streak: 6, todayXp: 20, goal: 20 };
    const tomorrow = { streak: 6, todayXp: 0, goal: 20 };
    const entries = widgetTimeline(now, today, tomorrow, null);
    expect(entries.map((e) => e.date)).toEqual([now, new Date(2026, 11, 17)]);
    expect(entries[0].props.done).toBe(true);
    expect(entries[1].props).toMatchObject({ goal: "0 / 20 urrats", done: false });
  });
});

describe("dayAfter (P65)", () => {
  const lesson = (id: string, d: number, xp: number): ProgressEvent => ({
    id: eventId(id),
    day: `2026-12-${String(d).padStart(2, "0")}` as LocalDay,
    at: instant(new Date(2026, 11, d, 20).getTime()),
    type: "lesson_done",
    lesson: "u_a1_01/l1",
    xp,
    perfect: false,
    combo: 0,
  });
  const now = new Date(2026, 11, 16, 21);

  it("con la meta de hoy cumplida, mañana empieza con la misma racha y sin XP", () => {
    const today = derive([lesson("a", 15, 10), lesson("b", 16, 10)], "2026-12-16" as LocalDay, instant(now.getTime()));
    const next = dayAfter([lesson("a", 15, 10), lesson("b", 16, 10)], "2026-12-16" as LocalDay);
    expect(next).toEqual({ streak: today.streak, todayXp: 0, goal: today.goal });
    expect(next.streak).toBeGreaterThan(0);
  });

  it("sin practicar hoy, mañana la racha ya no sigue", () => {
    expect(dayAfter([lesson("a", 15, 10)], "2026-12-16" as LocalDay)).toMatchObject({ streak: 0, todayXp: 0 });
  });
});
