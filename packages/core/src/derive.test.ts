import { describe, expect, it } from "vitest";
import { chestCoins } from "./chests";
import { derive } from "./derive";
import { eventId, instant, parseLocalDay, type Instant, type ProgressEvent, type ShopItem } from "./events";

const day = parseLocalDay;
const MIN = 60_000;
const HOUR = 60 * MIN;
/** Las 12:00 UTC del día, más `min` minutos. */
const noon = (d: string, min = 0) => instant(Date.parse(`${d}T12:00:00Z`) + min * MIN);

type LessonOpts = { xp?: number; perfect?: boolean; combo?: number; at?: Instant };
const lesson = (id: string, d: string, { xp = 10, perfect = false, combo = 0, at = noon(d) }: LessonOpts = {}): ProgressEvent => ({
  id: eventId(id),
  day: day(d),
  at,
  type: "lesson_done",
  lesson: `l_${id}`,
  xp,
  perfect,
  combo,
});
const spend = (id: string, d: string, item: ShopItem, coins: number, at = noon(d)): ProgressEvent => ({
  id: eventId(id),
  day: day(d),
  at,
  type: "spend",
  item,
  coins,
});
const wrong = (id: string, at: Instant): ProgressEvent => ({
  id: eventId(id),
  day: day(new Date(at).toISOString().slice(0, 10)),
  at,
  type: "answer",
  verdict: "wrong",
  words: ["etxe"],
  tags: [],
});

function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** El estado derivado entero; las tarjetas de srs, ordenadas por clave para poder compararlas. */
function snapshot({ srs, ...rest }: ReturnType<typeof derive>) {
  return JSON.stringify({ ...rest, srs: [...srs].sort(([a], [b]) => (a < b ? -1 : 1)) });
}

const dec5 = day("2026-12-05");
const derive5 = (log: ProgressEvent[], now = noon("2026-12-05")) => derive(log, dec5, now);

describe("derive", () => {
  const phone = [lesson("a", "2026-12-01"), lesson("b", "2026-12-02")];
  const mountain = [lesson("c", "2026-12-03"), lesson("d", "2026-12-04")];
  const tablet = [lesson("b", "2026-12-02"), lesson("e", "2026-12-05")];

  it("da el mismo estado en 1000 órdenes aleatorios con duplicados, gastos, fallos y potenciador", () => {
    const phoneDec5 = [wrong("w1", noon("2026-12-05", 10)), spend("sA", "2026-12-05", "shield", 40, noon("2026-12-05", 30))];
    const tabletDec5 = [
      wrong("w2", noon("2026-12-05", 15)),
      spend("sB", "2026-12-05", "xp_boost", 30, noon("2026-12-05", 20)),
      lesson("f", "2026-12-05", { at: noon("2026-12-05", 25) }),
    ];
    const all = [...phone, ...phoneDec5, ...mountain, ...tablet, ...tabletDec5];
    const now = noon("2026-12-05", 30);
    const reference = derive5(all, now);
    // 60 monedas de lecciones: el potenciador (30) entra, el protector (40) ya no cabe.
    expect(reference).toMatchObject({
      xp: 50 + 20,
      streak: 5,
      coins: 30,
      voided: ["sA"],
      shields: 0,
      lives: 3,
      nextLifeAt: noon("2026-12-05", 10 + 5 * 60),
      boostUntil: noon("2026-12-05", 35),
    });
    const random = mulberry32(2026);
    for (let i = 0; i < 1000; i++) {
      const log = [...all, ...all.filter(() => random() < 0.5)];
      for (let j = log.length - 1; j > 0; j--) {
        const k = Math.floor(random() * (j + 1));
        [log[j], log[k]] = [log[k], log[j]];
      }
      expect(snapshot(derive5(log, now))).toBe(snapshot(reference));
    }
  });

  it("la colocación de la prueba de nivel es la última, sin importar el orden del registro", () => {
    const placement = (id: string, unit: string, at: Instant): ProgressEvent => ({
      id: eventId(id), day: day("2026-12-09"), at, type: "placement", cefr: "A2", unit,
    });
    const today = day("2026-12-09");
    expect(derive([], today, noon("2026-12-09")).placement).toBeNull();
    const log = [placement("p1", "u1", noon("2026-12-09")), placement("p3", "u3", noon("2026-12-09", 5)), placement("p2", "u2", noon("2026-12-09", 5))];
    for (const l of [log, [...log].reverse()])
      expect(derive(l, today, noon("2026-12-09", 10)).placement).toEqual({ cefr: "A2", unit: "u3" });
  });

  it("cuenta para la racha el día del evento aunque llegue días después", () => {
    expect(derive5([...phone, ...tablet]).streak).toBe(1);
    expect(derive5([...phone, ...tablet, ...mountain]).streak).toBe(5);
  });

  it("corta la racha con un hueco de dos días", () => {
    expect(derive5([lesson("a", "2026-12-01"), lesson("b", "2026-12-02")]).streak).toBe(0);
  });

  it("mantiene la racha si hoy aún no hay lección", () => {
    expect(derive5([lesson("a", "2026-12-03"), lesson("b", "2026-12-04")]).streak).toBe(2);
  });

  it("suma el XP de eventos con fecha futura pero no los cuenta para la racha", () => {
    expect(derive5([lesson("a", "2026-12-05"), lesson("b", "2026-12-06", { xp: 7 })])).toMatchObject({ xp: 17, streak: 1 });
    expect(derive5([lesson("a", "2026-12-07")])).toMatchObject({ xp: 10, streak: 0 });
  });

  it("cruza cambios de mes, de año y el 29 de febrero", () => {
    const leap = [lesson("a", "2028-02-28"), lesson("b", "2028-02-29"), lesson("c", "2028-03-01")];
    expect(derive(leap, day("2028-03-01"), noon("2028-03-01")).streak).toBe(3);
    const newYear = [lesson("a", "2026-12-31"), lesson("b", "2027-01-01")];
    expect(derive(newYear, day("2027-01-01"), noon("2027-01-01")).streak).toBe(2);
    expect(derive(newYear, day("2027-01-02"), noon("2027-01-02")).streak).toBe(2);
    const noLeap = [lesson("a", "2027-02-28"), lesson("b", "2027-03-01")];
    expect(derive(noLeap, day("2027-03-01"), noon("2027-03-01")).streak).toBe(2);
  });

  it("cruza los cambios de horario de verano de Europa y América", () => {
    const spring = [lesson("a", "2026-03-28"), lesson("b", "2026-03-29"), lesson("c", "2026-03-30")];
    expect(derive(spring, day("2026-03-30"), noon("2026-03-30")).streak).toBe(3);
    const autumn = [lesson("a", "2026-11-01"), lesson("b", "2026-11-02")];
    expect(derive(autumn, day("2026-11-02"), noon("2026-11-02")).streak).toBe(2);
  });
});

describe("monedas", () => {
  it("da 10 monedas por lección y 5 más si es perfecta, más su cofre (P36)", () => {
    expect(derive5([lesson("a", "2026-12-04"), lesson("b", "2026-12-05", { perfect: true })]).coins).toBe(25 + chestCoins("b"));
  });

  it("anula un gasto sin saldo: no descuenta ni concede el objeto", () => {
    const state = derive5([lesson("a", "2026-12-04"), spend("s", "2026-12-04", "shield", 20, noon("2026-12-04", 1))]);
    expect(state).toMatchObject({ coins: 10, voided: ["s"], shields: 0 });
  });

  it("dos dispositivos con 150 monedas gastan 100 cada uno sin red: al fusionar quedan 50 y se anula uno (ADR 0005)", () => {
    const base = Array.from({ length: 15 }, (_, i) => lesson(`x${i}`, "2026-12-01"));
    const devA = [...base, spend("sA", "2026-12-02", "shield", 100)];
    const devB = [...base, spend("sB", "2026-12-02", "xp_boost", 100, noon("2026-12-02", 5))];
    const dec2 = (log: ProgressEvent[]) => derive(log, day("2026-12-02"), noon("2026-12-02", 6));
    expect(dec2(devA)).toMatchObject({ coins: 50, voided: [], shields: 1 });
    expect(dec2(devB)).toMatchObject({ coins: 50, voided: [] });
    for (const merged of [[...devA, ...devB], [...devB, ...devA]])
      expect(dec2(merged)).toMatchObject({ coins: 50, voided: ["sB"], shields: 1, boostUntil: null });
  });

  it("una lección del mismo día paga un gasto posterior aunque su id ordene después", () => {
    const log = [lesson("z", "2026-12-05", { at: noon("2026-12-05", -60) }), spend("a", "2026-12-05", "shield", 10)];
    expect(derive5(log)).toMatchObject({ coins: 0, voided: [], shields: 1 });
  });
});

describe("XP", () => {
  it.each([
    [{ combo: 4 }, 10],
    [{ combo: 5 }, 12],
    [{ combo: 9 }, 12],
    [{ combo: 10 }, 15],
    [{ perfect: true }, 15],
    [{ perfect: true, combo: 10 }, 20],
  ])("lección de 10 XP con %j da %i", (opts, xp) => {
    expect(derive5([lesson("a", "2026-12-05", opts)]).xp).toBe(xp);
  });

  // El potenciador se compra el 5 a las 12:00 y dura 15 minutos; la lección del 4 lo paga y suma 10 sin doblar.
  const boost = [lesson("f", "2026-12-04"), spend("b", "2026-12-05", "xp_boost", 10)];
  it.each([
    [-1, 10],
    [0, 20],
    [15 * MIN - 1, 20],
    [15 * MIN, 10],
  ])("una lección %i ms después de activar el potenciador da %i XP", (ms, xp) => {
    expect(derive5([...boost, lesson("l", "2026-12-05", { at: instant(noon("2026-12-05") + ms) })]).xp).toBe(10 + xp);
  });

  it("dos potenciadores solapados no se acumulan", () => {
    const log = [...boost, lesson("g", "2026-12-04"), spend("b2", "2026-12-05", "xp_boost", 10, noon("2026-12-05", 5))];
    expect(derive5([...log, lesson("l", "2026-12-05", { at: noon("2026-12-05", 10) })]).xp).toBe(20 + 20);
  });

  it("boostUntil marca el fin de la ventana mientras dura y luego es null", () => {
    expect(derive5(boost, noon("2026-12-05", 14)).boostUntil).toBe(noon("2026-12-05", 15));
    expect(derive5(boost, noon("2026-12-05", 15)).boostUntil).toBeNull();
  });
});

describe("vidas", () => {
  const t = noon("2026-12-05");
  const fails = (n: number) => Array.from({ length: n }, (_, i) => wrong(`w${i}`, instant(t + i * MIN)));

  it("empieza con 5 vidas y sin espera", () => {
    expect(derive5([])).toMatchObject({ lives: 5, nextLifeAt: null });
  });

  it("cada fallo quita una vida y la siguiente llega 5 horas después del primero", () => {
    expect(derive5(fails(3), instant(t + 3 * MIN))).toMatchObject({ lives: 2, nextLifeAt: t + 5 * HOUR });
  });

  it("regenera una vida por cada periodo completo y se detiene en el máximo", () => {
    expect(derive5(fails(3), instant(t + 10 * HOUR + MIN))).toMatchObject({ lives: 4, nextLifeAt: t + 15 * HOUR });
    expect(derive5(fails(3), instant(t + 20 * HOUR))).toMatchObject({ lives: 5, nextLifeAt: null });
  });

  it("no baja de 0 y una recarga las llena", () => {
    const funded = [lesson("f", "2026-12-04"), ...fails(7)];
    expect(derive5(funded, instant(t + 10 * MIN))).toMatchObject({ lives: 0, nextLifeAt: t + 5 * HOUR });
    const refill = spend("r", "2026-12-05", "lives_refill", 10, instant(t + 8 * MIN));
    expect(derive5([...funded, refill], instant(t + 10 * MIN))).toMatchObject({ lives: 5, nextLifeAt: null });
    const after = wrong("w9", instant(t + 9 * MIN));
    expect(derive5([...funded, refill, after], instant(t + 10 * MIN))).toMatchObject({
      lives: 4,
      nextLifeAt: t + 9 * MIN + 5 * HOUR,
    });
  });

  it("una práctica terminada devuelve una vida, sin pasar del máximo", () => {
    const done = (id: string, at: Instant): ProgressEvent => ({ id: eventId(id), day: day("2026-12-05"), at, type: "practice_done" });
    expect(derive5([...fails(3), done("p", instant(t + 4 * MIN))], instant(t + 5 * MIN))).toMatchObject({
      lives: 3,
      nextLifeAt: t + 5 * HOUR,
    });
    expect(derive5([...fails(1), done("p", instant(t + 4 * MIN))], instant(t + 5 * MIN))).toMatchObject({ lives: 5, nextLifeAt: null });
    expect(derive5([done("p", instant(t - MIN)), ...fails(1)], instant(t + 5 * MIN))).toMatchObject({ lives: 4 });
  });

  it("los fallos en práctica no cuestan vidas", () => {
    const practiced = fails(3).map((e) => ({ ...e, practice: true }) as ProgressEvent);
    expect(derive5(practiced, instant(t + 5 * MIN))).toMatchObject({ lives: 5, nextLifeAt: null });
  });

  it("una recarga anulada no devuelve vidas", () => {
    const refill = spend("r", "2026-12-05", "lives_refill", 10, instant(t + 8 * MIN));
    expect(derive5([...fails(7), refill], instant(t + 10 * MIN))).toMatchObject({ lives: 0, voided: ["r"] });
  });
});

describe("racha con protectores y arreglos", () => {
  const days = (...ds: string[]) => ds.map((d) => lesson(`l${d}`, d));
  // Se compra después de la lección del día, con lo que esa lección paga.
  const shield = (id: string, d: string) => spend(id, d, "shield", 10, noon(d, 1));
  const repair = (d: string) => spend(`r${d}`, d, "streak_repair", 10, noon(d, 1));

  it("un protector cubre un día sin lección sin sumarlo", () => {
    const log = [...days("2026-12-01", "2026-12-02", "2026-12-04"), shield("s", "2026-12-02")];
    expect(derive(log, day("2026-12-04"), noon("2026-12-04"))).toMatchObject({ streak: 3, shields: 0 });
  });

  it("dos protectores cubren dos días seguidos sin lección", () => {
    const log = [...days("2026-12-01", "2026-12-02", "2026-12-05"), shield("s1", "2026-12-02"), shield("s2", "2026-12-02")];
    expect(derive5(log)).toMatchObject({ streak: 3, shields: 0 });
  });

  it("sin protectores la racha se corta", () => {
    expect(derive(days("2026-12-01", "2026-12-02", "2026-12-04"), day("2026-12-04"), noon("2026-12-04")).streak).toBe(1);
  });

  it("un protector comprado después del día perdido no lo cubre ni se gasta", () => {
    const log = [...days("2026-12-01", "2026-12-02", "2026-12-04"), shield("s", "2026-12-04")];
    expect(derive(log, day("2026-12-04"), noon("2026-12-04"))).toMatchObject({ streak: 1, shields: 1 });
  });

  it("hoy no gasta protector aunque aún no haya lección", () => {
    const log = [...days("2026-12-03", "2026-12-04"), shield("s", "2026-12-04")];
    expect(derive5(log)).toMatchObject({ streak: 2, shields: 1 });
  });

  it("un arreglo recupera un hueco de hasta 3 días antes de su día", () => {
    const log = [...days("2026-12-01", "2026-12-02", "2026-12-06"), repair("2026-12-06")];
    expect(derive(log, day("2026-12-06"), noon("2026-12-06")).streak).toBe(3);
  });

  it("un arreglo recupera la racha aunque hoy aún no haya lección", () => {
    const log = [...days("2026-12-01", "2026-12-02"), repair("2026-12-05")];
    expect(derive5(log)).toMatchObject({ streak: 2, voided: [] });
  });

  it("un arreglo no cubre un hueco de 4 días", () => {
    const log = [...days("2026-12-01", "2026-12-02", "2026-12-07"), repair("2026-12-07")];
    expect(derive(log, day("2026-12-07"), noon("2026-12-07")).streak).toBe(1);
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

describe("lessonsDone", () => {
  it("junta las lecciones terminadas, sin duplicados", () => {
    const log = [lesson("a", "2026-12-01"), lesson("b", "2026-12-02"), lesson("a", "2026-12-01"), { ...lesson("c", "2026-12-02"), lesson: "l_b" }];
    expect([...derive(log, day("2026-12-02"), noon("2026-12-02")).lessonsDone].sort()).toEqual(["l_a", "l_b"]);
  });
});
