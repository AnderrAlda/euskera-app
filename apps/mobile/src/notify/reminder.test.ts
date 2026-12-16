import { eventId, instant, type LocalDay, type ProgressEvent } from "@euskera/core";
import { describe, expect, it } from "vitest";
import {
  DAYS_AHEAD,
  MESSAGES,
  REMINDER_TIMES,
  RISK_AT,
  RISK_MESSAGES,
  practiceOf,
  loadReminder,
  parseReminder,
  planReminders,
  saveReminder,
  syncReminders,
  type Notifier,
  type PlannedReminder,
} from "./reminder";

const memory = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
};

describe("planReminders", () => {
  const at8 = { hour: 8, minute: 0 };

  it("programa un aviso al día a la hora elegida, empezando hoy si aún no ha pasado", () => {
    const plan = planReminders(at8, new Date(2026, 11, 9, 7, 59));
    expect(plan).toHaveLength(DAYS_AHEAD);
    expect(plan[0].at).toEqual(new Date(2026, 11, 9, 8, 0));
    expect(plan[1].at).toEqual(new Date(2026, 11, 10, 8, 0));
    expect(plan.at(-1)!.at).toEqual(new Date(2026, 11, 9 + DAYS_AHEAD - 1, 8, 0));
    for (const p of plan) expect([p.at.getHours(), p.at.getMinutes()]).toEqual([8, 0]);
  });

  it("si la hora de hoy ya pasó (o es justo ahora), empieza mañana", () => {
    expect(planReminders(at8, new Date(2026, 11, 9, 8, 0))[0].at).toEqual(new Date(2026, 11, 10, 8, 0));
    expect(planReminders({ hour: 21, minute: 30 }, new Date(2026, 11, 9, 22))[0].at).toEqual(
      new Date(2026, 11, 10, 21, 30),
    );
  });

  it("cruza meses y años", () => {
    const plan = planReminders(at8, new Date(2026, 11, 31, 9));
    expect(plan[0].at).toEqual(new Date(2027, 0, 1, 8, 0));
    expect(plan[0].id).toBe("recordatorio-2027-01-01");
  });

  it("cada aviso lleva un id por día y el texto cambia de un día al siguiente", () => {
    const plan = planReminders(at8, new Date(2026, 11, 9, 7));
    expect(plan[0].id).toBe("recordatorio-2026-12-09");
    expect(new Set(plan.map((p) => p.id)).size).toBe(plan.length);
    for (let i = 1; i < plan.length; i++) expect(plan[i].body).not.toBe(plan[i - 1].body);
    for (const p of plan) expect(MESSAGES).toContainEqual({ title: p.title, body: p.body });
  });

  it("el texto de un día no depende de cuándo se reprograma", () => {
    const a = planReminders(at8, new Date(2026, 11, 9, 7));
    const b = planReminders(at8, new Date(2026, 11, 12, 7));
    expect(b[0]).toEqual(a[3]);
  });
});

describe("REMINDER_TIMES", () => {
  it("sugiere momentos de adulto con horas válidas y ids distintos", () => {
    expect(REMINDER_TIMES.map((t) => t.id)).toEqual(["cafe", "transporte", "cena"]);
    for (const t of REMINDER_TIMES) expect(parseReminder(JSON.stringify(t.time))).toEqual(t.time);
  });
});

describe("guardar la hora", () => {
  it("guarda, lee y quita el recordatorio", () => {
    const s = memory();
    expect(loadReminder(s)).toBeNull();
    saveReminder({ hour: 21, minute: 30 }, s);
    expect(s.getItem("euskera.reminder.v1")).toBe(JSON.stringify({ hour: 21, minute: 30 }));
    expect(loadReminder(s)).toEqual({ hour: 21, minute: 30 });
    saveReminder(null, s);
    expect(loadReminder(s)).toBeNull();
  });

  it("descarta lo que no es una hora válida", () => {
    for (const raw of ["", "{", "null", "[]", '{"hour":24,"minute":0}', '{"hour":8,"minute":60}', '{"hour":8.5,"minute":0}', '{"hour":"8","minute":0}'])
      expect(parseReminder(raw)).toBeNull();
  });

  it("sin almacenamiento o si falla, no rompe", () => {
    expect(loadReminder(undefined)).toBeNull();
    const broken = { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); }, removeItem: () => { throw new Error("x"); } };
    expect(loadReminder(broken)).toBeNull();
    expect(() => saveReminder({ hour: 8, minute: 0 }, broken)).not.toThrow();
  });
});

describe("syncReminders", () => {
  const fake = (existing: string[] = []) => {
    const scheduled = new Map<string, PlannedReminder | null>(existing.map((id) => [id, null]));
    const notifier: Notifier = {
      scheduledIds: async () => [...scheduled.keys()],
      cancel: async (id) => void scheduled.delete(id),
      schedule: async (p) => void scheduled.set(p.id, p),
    };
    return { scheduled, notifier };
  };

  it("programa el plan completo a la hora elegida", async () => {
    const { scheduled, notifier } = fake();
    const n = await syncReminders(notifier, { hour: 18, minute: 30 }, new Date(2026, 11, 9, 12));
    expect(n).toBe(DAYS_AHEAD);
    expect([...scheduled.values()]).toEqual(planReminders({ hour: 18, minute: 30 }, new Date(2026, 11, 9, 12)));
  });

  it("al reprogramar sustituye los avisos propios y deja los ajenos", async () => {
    const { scheduled, notifier } = fake(["recordatorio-2026-12-01", "otro-aviso"]);
    await syncReminders(notifier, { hour: 8, minute: 0 }, new Date(2026, 11, 9, 12));
    await syncReminders(notifier, { hour: 8, minute: 0 }, new Date(2026, 11, 9, 12));
    expect(scheduled.has("otro-aviso")).toBe(true);
    expect(scheduled.has("recordatorio-2026-12-01")).toBe(false);
    expect(scheduled.size).toBe(DAYS_AHEAD + 1);
  });

  it("sin recordatorio, quita los propios y no programa nada", async () => {
    const { scheduled, notifier } = fake(["recordatorio-2026-12-10", "otro-aviso"]);
    expect(await syncReminders(notifier, null, new Date(2026, 11, 9, 12))).toBe(0);
    expect([...scheduled.keys()]).toEqual(["otro-aviso"]);
  });
});

describe("recordatorio inteligente (P62)", () => {
  const at8 = { hour: 8, minute: 0 };
  const day = (d: number) => `2026-12-${String(d).padStart(2, "0")}` as LocalDay;
  const none = { usual: null, done: [], risk: [], streak: 0 };

  it("tras una semana practicando a las 22:00, el plan se mueve a las 22:00", () => {
    // Hora local del dispositivo: el instante sale de `new Date(año, mes, día, 22)`.
    const log = Array.from({ length: 7 }, (_, i): ProgressEvent => ({
      id: eventId(`l${i}`),
      day: day(16 - i),
      at: instant(new Date(2026, 11, 16 - i, 22, 0).getTime()),
      type: "lesson_done",
      lesson: "u_a1_01/l1",
      xp: 10,
      perfect: false,
      combo: 0,
    }));
    const practice = practiceOf({ events: log, today: day(16), streak: 0, shields: 0, practicedDays: new Set() });
    expect(practice.usual).toEqual({ hour: 22, minute: 0 });
    const plan = planReminders(at8, new Date(2026, 11, 16, 23), practice);
    expect(plan).toHaveLength(DAYS_AHEAD);
    for (const p of plan) expect([p.at.getHours(), p.at.getMinutes()]).toEqual([22, 0]);
  });

  it("sin hora habitual se queda la elegida", () => {
    expect(planReminders(at8, new Date(2026, 11, 16, 7), none)).toEqual(planReminders(at8, new Date(2026, 11, 16, 7)));
  });

  it("si hoy ya cumplió la meta, hoy no hay aviso", () => {
    const plan = planReminders(at8, new Date(2026, 11, 16, 7), { ...none, done: [day(16)] });
    expect(plan).toHaveLength(DAYS_AHEAD);
    expect(plan[0].id).toBe("recordatorio-2026-12-17");
  });

  it("el día en juego, un único aviso de racha tranquilo, no antes de RISK_AT ni de la hora del aviso", () => {
    const plan = planReminders(at8, new Date(2026, 11, 16, 7), { ...none, risk: [day(16)], streak: 5 });
    expect(plan[0].id).toBe("recordatorio-2026-12-16");
    expect(plan[0].at).toEqual(new Date(2026, 11, 16, RISK_AT.hour, RISK_AT.minute));
    expect(plan[0].body).toContain("5 días");
    expect(plan.filter((p) => p.id === plan[0].id)).toHaveLength(1);
    expect(plan[1].at).toEqual(new Date(2026, 11, 17, 8, 0));
    expect(MESSAGES.map((m) => m.body)).toContain(plan[1].body);
    const late = planReminders({ hour: 23, minute: 15 }, new Date(2026, 11, 16, 7), { ...none, risk: [day(16)], streak: 5 });
    expect(late[0].at).toEqual(new Date(2026, 11, 16, 23, 15));
    for (const m of RISK_MESSAGES) expect(m.body(1)).not.toMatch(/!|perder|pierdes/i);
  });

  it("practiceOf: hoy hecho y racha en juego mañana", () => {
    const p = practiceOf({ events: [], today: day(16), streak: 3, shields: 0, practicedDays: new Set([day(15), day(16)]) });
    expect(p).toEqual({ usual: null, done: [day(16)], risk: [day(17)], streak: 3 });
  });

  it("practiceOf no cambia con eventos que no mueven el plan: ReminderSync no reprograma por ellos", () => {
    const base = { today: day(16), streak: 3, shields: 0, practicedDays: new Set([day(15), day(16)]) };
    const lesson = (id: string, h: number): ProgressEvent => ({ id: eventId(id), day: day(16), at: instant(new Date(2026, 11, 16, h).getTime()), type: "lesson_done", lesson: "u_a1_01/l1", xp: 10, perfect: false, combo: 0 });
    const answer: ProgressEvent = { id: eventId("a"), day: day(16), at: instant(new Date(2026, 11, 16, 9).getTime()), type: "answer", verdict: "correct", words: [], tags: [] };
    const key = (events: ProgressEvent[]) => JSON.stringify(practiceOf({ ...base, events }));
    expect(key([lesson("x", 8), answer, lesson("y", 10)])).toBe(key([lesson("x", 8)]));
    expect(key([lesson("x", 8)])).not.toBe(JSON.stringify(practiceOf({ ...base, practicedDays: new Set([day(15)]), events: [lesson("x", 8)] })));
    for (const m of RISK_MESSAGES) expect(m.body(1)).not.toMatch(/1 día seguidos/);
  });

  it("syncReminders usa la hora habitual y el plan del progreso", async () => {
    const scheduled = new Map<string, PlannedReminder>();
    const notifier: Notifier = { scheduledIds: async () => [...scheduled.keys()], cancel: async (id) => void scheduled.delete(id), schedule: async (p) => void scheduled.set(p.id, p) };
    const practice = { ...none, usual: { hour: 22, minute: 0 }, done: [day(16)] };
    await syncReminders(notifier, at8, new Date(2026, 11, 16, 7), practice);
    expect([...scheduled.values()]).toEqual(planReminders(at8, new Date(2026, 11, 16, 7), practice));
    expect([...scheduled.values()][0].at).toEqual(new Date(2026, 11, 17, 22, 0));
    // Sin recordatorio elegido, el progreso no programa nada.
    expect(await syncReminders(notifier, null, new Date(2026, 11, 16, 7), practice)).toBe(0);
  });
});
