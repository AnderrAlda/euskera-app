import { describe, expect, it } from "vitest";
import { addDays, eventId, instant, parseLocalDay, type LocalDay, type ProgressEvent } from "./events";
import { REMINDER_RULES, reminderTime, riskDays, usualPracticeTime } from "./reminders";

// Historias simuladas en UTC: la hora local de cada evento es la de su instante en UTC.
const minuteOf = (at: number) => {
  const d = new Date(at);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
};
const today = parseLocalDay("2026-12-16");
let n = 0;
const lesson = (day: LocalDay, hhmm: string): ProgressEvent => ({
  id: eventId(`e${n++}`),
  day,
  at: instant(Date.parse(`${day}T${hhmm}:00Z`)),
  type: "lesson_done",
  lesson: "u_a1_01/l1",
  xp: 10,
  perfect: false,
  combo: 0,
});
/** Una lección cada uno de los últimos `days` días (hoy incluido) a la hora `hhmm`. */
const week = (hhmm: string, days = 7) => Array.from({ length: days }, (_, i) => lesson(addDays(today, -i), hhmm));
const at8 = { hour: 8, minute: 0 };

describe("usualPracticeTime (P62)", () => {
  it("tras una semana practicando a las 22:00, la hora habitual es las 22:00", () => {
    expect(usualPracticeTime(week("22:00"), today, minuteOf)).toEqual({ hour: 22, minute: 0 });
  });

  it("sin bastantes días practicados en la última semana no hay hora habitual", () => {
    expect(usualPracticeTime([], today, minuteOf)).toBeNull();
    expect(usualPracticeTime(week("22:00", REMINDER_RULES.MIN_DAYS - 1), today, minuteOf)).toBeNull();
    expect(usualPracticeTime(week("22:00", REMINDER_RULES.MIN_DAYS), today, minuteOf)).toEqual({ hour: 22, minute: 0 });
  });

  it("solo mira la última semana: lo de antes no cuenta", () => {
    const old = Array.from({ length: 7 }, (_, i) => lesson(addDays(today, -7 - i), "22:00"));
    expect(usualPracticeTime(old, today, minuteOf)).toBeNull();
    expect(usualPracticeTime([...old, ...week("08:10", 4)], today, minuteOf)).toEqual({ hour: 8, minute: 0 });
  });

  it("cuenta la primera lección de cada día, no cuántas hace", () => {
    const log = [...week("19:00", 4), ...Array.from({ length: 10 }, () => lesson(today, "23:30"))];
    expect(usualPracticeTime(log, today, minuteOf)).toEqual({ hour: 19, minute: 0 });
  });

  it("usa la mediana: un día raro no mueve la hora", () => {
    const log = [...week("21:40", 6), lesson(addDays(today, -6), "07:00")];
    expect(usualPracticeTime(log, today, minuteOf)).toEqual({ hour: 21, minute: 30 });
  });

  it("redondea hacia abajo al cuarto de hora: el aviso llega justo antes, no después", () => {
    expect(usualPracticeTime(week("22:14"), today, minuteOf)).toEqual({ hour: 22, minute: 0 });
    expect(usualPracticeTime(week("22:15"), today, minuteOf)).toEqual({ hour: 22, minute: 15 });
  });

  it("de noche no se confunde: 23:50 y 00:20 dan una hora cerca de medianoche, no el mediodía", () => {
    const log = [0, 1, 2, 3].map((i) => lesson(addDays(today, -i), i % 2 ? "00:20" : "23:50"));
    log.push(lesson(addDays(today, -4), "00:30"));
    expect(usualPracticeTime(log, today, minuteOf)).toEqual({ hour: 0, minute: 15 });
  });

  it("ignora lo anterior a un reinicio, los duplicados y lo que no es una lección", () => {
    const reset: ProgressEvent = { id: eventId("r"), day: today, at: instant(Date.parse(`${today}T00:01:00Z`)), type: "reset" };
    const dup = week("22:00");
    expect(usualPracticeTime([...dup, ...dup, reset], today, minuteOf)).toBeNull();
    const answers = week("10:00").map((e) => ({ ...e, id: eventId(`a${e.id}`), type: "answer", verdict: "correct", words: [], tags: [] }) as ProgressEvent);
    expect(usualPracticeTime([...week("22:00"), ...answers], today, minuteOf)).toEqual({ hour: 22, minute: 0 });
  });
});

describe("reminderTime (P62)", () => {
  it("se mueve a la hora habitual; sin ella, se queda la elegida", () => {
    expect(reminderTime(at8, week("22:00"), today, minuteOf)).toEqual({ hour: 22, minute: 0 });
    expect(reminderTime(at8, week("22:00", 2), today, minuteOf)).toEqual(at8);
  });
});

describe("riskDays (P62)", () => {
  const yesterday = addDays(today, -1);
  it("sin racha no hay nada que perder", () => {
    expect(riskDays({ streak: 0, shields: 0, practicedDays: new Set() }, today)).toEqual([]);
  });

  it("con racha y la meta de hoy sin cumplir, la racha está en juego hoy", () => {
    expect(riskDays({ streak: 3, shields: 0, practicedDays: new Set([yesterday]) }, today)).toEqual([today]);
  });

  it("con la meta de hoy cumplida, lo próximo en juego es mañana", () => {
    expect(riskDays({ streak: 4, shields: 0, practicedDays: new Set([yesterday, today]) }, today)).toEqual([addDays(today, 1)]);
  });

  it("con un protector la racha no se pierde: no hay aviso", () => {
    expect(riskDays({ streak: 3, shields: 1, practicedDays: new Set([yesterday]) }, today)).toEqual([]);
  });
});
