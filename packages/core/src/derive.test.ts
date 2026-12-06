import { describe, expect, it } from "vitest";
import { derive } from "./derive";
import { eventId, parseLocalDay, type ProgressEvent } from "./events";

const day = parseLocalDay;
const lesson = (id: string, d: string, xp = 10): ProgressEvent => ({
  id: eventId(id),
  day: day(d),
  type: "lesson_done",
  lesson: `l_${id}`,
  xp,
});

function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Escenario del ADR 0005: móvil, tablet y dos días en el monte sin red subidos el 5 de diciembre.
const phone = [lesson("a", "2026-12-01"), lesson("b", "2026-12-02")];
const mountain = [lesson("c", "2026-12-03"), lesson("d", "2026-12-04")];
const tablet = [lesson("b", "2026-12-02"), lesson("e", "2026-12-05")];
const dec5 = day("2026-12-05");

describe("derive", () => {
  it("da el mismo estado en 1000 órdenes aleatorios con duplicados", () => {
    const all = [...phone, ...mountain, ...tablet];
    const random = mulberry32(2026);
    for (let i = 0; i < 1000; i++) {
      const log = [...all, ...all.filter(() => random() < 0.5)];
      for (let j = log.length - 1; j > 0; j--) {
        const k = Math.floor(random() * (j + 1));
        [log[j], log[k]] = [log[k], log[j]];
      }
      expect(derive(log, dec5)).toEqual({ xp: 50, streak: 5 });
    }
  });

  it("cuenta para la racha el día del evento aunque llegue días después", () => {
    expect(derive([...phone, ...tablet], dec5).streak).toBe(1);
    expect(derive([...phone, ...tablet, ...mountain], dec5).streak).toBe(5);
  });

  it("corta la racha con un hueco de dos días", () => {
    expect(derive([lesson("a", "2026-12-01"), lesson("b", "2026-12-02")], dec5).streak).toBe(0);
  });

  it("mantiene la racha si hoy aún no hay lección", () => {
    expect(derive([lesson("a", "2026-12-03"), lesson("b", "2026-12-04")], dec5).streak).toBe(2);
  });

  it("suma el XP de eventos con fecha futura pero no los cuenta para la racha", () => {
    expect(derive([lesson("a", "2026-12-05"), lesson("b", "2026-12-06", 7)], dec5)).toEqual({ xp: 17, streak: 1 });
    expect(derive([lesson("a", "2026-12-07")], dec5)).toEqual({ xp: 10, streak: 0 });
  });

  it("cruza cambios de mes, de año y el 29 de febrero", () => {
    const leap = [lesson("a", "2028-02-28"), lesson("b", "2028-02-29"), lesson("c", "2028-03-01")];
    expect(derive(leap, day("2028-03-01")).streak).toBe(3);
    const newYear = [lesson("a", "2026-12-31"), lesson("b", "2027-01-01")];
    expect(derive(newYear, day("2027-01-01")).streak).toBe(2);
    expect(derive(newYear, day("2027-01-02")).streak).toBe(2);
    const noLeap = [lesson("a", "2027-02-28"), lesson("b", "2027-03-01")];
    expect(derive(noLeap, day("2027-03-01")).streak).toBe(2);
  });

  it("cruza los cambios de horario de verano de Europa y América", () => {
    const spring = [lesson("a", "2026-03-28"), lesson("b", "2026-03-29"), lesson("c", "2026-03-30")];
    expect(derive(spring, day("2026-03-30")).streak).toBe(3);
    const autumn = [lesson("a", "2026-11-01"), lesson("b", "2026-11-02")];
    expect(derive(autumn, day("2026-11-02")).streak).toBe(2);
  });
});

describe("parseLocalDay", () => {
  it.each(["2026-12-05", "2028-02-29", "2026-01-01", "2026-12-31"])("acepta %s", (s) => {
    expect(parseLocalDay(s)).toBe(s);
  });

  it.each(["2026-02-30", "2027-02-29", "2026-1-5", "2026-13-01", "2026-12-00", "2026-12-05T10:00", " 2026-12-05", ""])(
    "rechaza %j",
    (s) => {
      expect(() => parseLocalDay(s)).toThrow();
    },
  );
});
