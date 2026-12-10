// Misiones diarias y reto mensual (roadmap P37). Las misiones cuentan el día en que se practicó (`event.day`),
// aunque el evento llegue días después; reclamar su premio es un evento `quest_claim` con las monedas congeladas.
import type { EventBody, EventId, LocalDay, ProgressEvent } from "./events";

export const RULES_QUESTS = {
  /** Misiones hechas en un mes (de las tres diarias) para ganar la insignia del mes. */
  MONTHLY_TARGET: 30,
} as const;

/** Qué se mide en un día: lecciones, aciertos (también con errata), lecciones perfectas o la mejor combo. */
export type QuestKind = "lessons" | "correct" | "perfect" | "combo";
export type Quest = { id: string; kind: QuestKind; target: number; coins: number };

const q = (kind: QuestKind, target: number, coins: number): Quest => ({ id: `${kind}_${target}`, kind, target, coins });
// Tres niveles; cada día sale una de cada nivel, de tipos distintos.
const TIERS: readonly (readonly Quest[])[] = [
  [q("lessons", 1, 5), q("correct", 10, 5)],
  [q("lessons", 2, 10), q("correct", 20, 10), q("combo", 5, 10)],
  [q("lessons", 3, 15), q("perfect", 1, 15), q("combo", 10, 15)],
];
export const QUESTS: readonly Quest[] = TIERS.flat();

/** Un índice estable en [0, n) a partir de la semilla (FNV-1a con el mezclado final de murmur3). */
export function pick(seed: string, n: number) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) % n;
}

/** Las tres misiones del día, siempre las mismas para el mismo día en cualquier dispositivo. */
export function dailyQuests(day: LocalDay): Quest[] {
  const picked: Quest[] = [];
  TIERS.forEach((tier, i) => {
    const free = tier.filter((t) => !picked.some((p) => p.kind === t.kind));
    picked.push(free[pick(`${day}/${i}`, free.length)]!);
  });
  return picked;
}

type Claim = Extract<EventBody, { type: "quest_claim" }>;
export const claimQuest = (questDay: LocalDay, quest: Quest): Claim => ({
  type: "quest_claim",
  quest: quest.id,
  questDay,
  coins: quest.coins,
});

type DayStats = Record<QuestKind, number>;

function dayStats(events: readonly ProgressEvent[]) {
  const days = new Map<LocalDay, DayStats>();
  const of = (d: LocalDay) => {
    let s = days.get(d);
    if (!s) days.set(d, (s = { lessons: 0, correct: 0, perfect: 0, combo: 0 }));
    return s;
  };
  for (const e of events) {
    if (e.type === "lesson_done") {
      const s = of(e.day);
      s.lessons++;
      if (e.perfect) s.perfect++;
      s.combo = Math.max(s.combo, e.combo);
    } else if (e.type === "answer" && e.verdict !== "wrong") of(e.day).correct++;
  }
  return days;
}

const monthOf = (d: LocalDay) => d.slice(0, 7);

/**
 * Estado de las misiones: las de hoy con su progreso, los reclamos válidos (los demás no dan monedas),
 * el reto del mes en curso y las insignias ganadas. Un reclamo vale si la misión tocaba ese día, estaba hecha,
 * no se reclamó antes, no se registró antes del día de la misión y no pide más premio que el de la misión.
 */
export function quests(events: readonly ProgressEvent[], today: LocalDay) {
  const stats = dayStats(events);
  const done = (d: LocalDay, quest: Quest) => (stats.get(d)?.[quest.kind] ?? 0) >= quest.target;

  const claimed = new Set<string>();
  const validClaims = new Set<EventId>();
  // En orden canónico (día, instante, id): el reclamo que vale es el mismo en todos los dispositivos.
  const claims = events
    .filter((e) => e.type === "quest_claim")
    .sort((a, b) => (a.day !== b.day ? (a.day < b.day ? -1 : 1) : a.at - b.at || (a.id < b.id ? -1 : 1)));
  for (const e of claims) {
    if (e.day < e.questDay) continue;
    const key = `${e.questDay}/${e.quest}`;
    const quest = dailyQuests(e.questDay).find((x) => x.id === e.quest);
    // El premio congelado nunca puede superar el de la misión: un evento manipulado no crea monedas.
    if (claimed.has(key) || !quest || e.coins > quest.coins || !done(e.questDay, quest)) continue;
    claimed.add(key);
    validClaims.add(e.id);
  }

  const doneByMonth = new Map<string, number>();
  for (const d of stats.keys()) {
    const n = dailyQuests(d).filter((x) => done(d, x)).length;
    doneByMonth.set(monthOf(d), (doneByMonth.get(monthOf(d)) ?? 0) + n);
  }
  const month = monthOf(today);
  return {
    /** El día de las misiones que se enseñan: el reclamo lo lleva aunque se registre pasada la medianoche. */
    questDay: today,
    quests: dailyQuests(today).map((x) => ({
      ...x,
      progress: Math.min(x.target, stats.get(today)?.[x.kind] ?? 0),
      done: done(today, x),
      claimed: claimed.has(`${today}/${x.id}`),
    })),
    validClaims: validClaims as ReadonlySet<EventId>,
    month: { month, done: doneByMonth.get(month) ?? 0, target: RULES_QUESTS.MONTHLY_TARGET, badge: badgeFor(month) },
    badges: [...doneByMonth]
      .filter(([m, n]) => m <= month && n >= RULES_QUESTS.MONTHLY_TARGET)
      .map(([m]) => badgeFor(m))
      .sort((a, b) => (a.month < b.month ? -1 : 1)),
  };
}

export type Badge = { month: string; name: string; what: string };

// Una insignia por mes, ligada a una fecha o una estación del calendario vasco (nombres provisionales hasta P11).
const BADGES = [
  ["Danborrada", "El 20 de enero suenan los tambores."],
  ["Inauteriak", "Carnavales de pueblo, con sus personajes."],
  ["Txotx", "Temporada de sidrería."],
  ["Udaberria", "Llega la primavera al monte."],
  ["Loreak", "Mayo en flor."],
  ["San Juan", "Hogueras la noche más corta."],
  ["Sanferminak", "Julio en Iruñea."],
  ["Aste Nagusia", "La gran semana de agosto."],
  ["Estropadak", "Regatas de traineras en septiembre."],
  ["Gaztainak", "Castañas asadas de otoño."],
  ["Udazkena", "Hojas en el hayedo."],
  ["Euskararen Eguna", "El 3 de diciembre, día del euskera."],
] as const;

export function badgeFor(month: string): Badge {
  const [name, what] = BADGES[Number(month.slice(5, 7)) - 1]!;
  return { month, name, what };
}
