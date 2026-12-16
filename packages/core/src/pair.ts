// Racha compartida y reto semanal entre dos amigos (roadmap P51). Puro: lo usan la app y los tests.
// Un día «practicado» es un día local con al menos una lección o una práctica terminada (lo da el servidor con
// `pair_days`, supabase/migrations/20261222000100_streak_pairs.sql). Solo cuentan los días desde que empezó la pareja.
import { addDays, type LocalDay } from "./events";
import { weekOf } from "./leagues";

export const PAIR_RULES = {
  /** Días de práctica que hay que sumar entre los dos en una semana (de lunes a domingo). */
  WEEK_GOAL: 10,
} as const;

type Days = ReadonlySet<LocalDay>;

/**
 * Días seguidos en que practicaron los dos, desde `since`. Está viva hasta que acaba el día: si hoy aún falta
 * alguno, cuenta hasta ayer.
 */
export function sharedStreak(mine: Days, theirs: Days, since: LocalDay, today: LocalDay): number {
  const both = (d: LocalDay) => d >= since && mine.has(d) && theirs.has(d);
  let d = both(today) ? today : addDays(today, -1);
  let n = 0;
  for (; both(d); d = addDays(d, -1)) n++;
  return n;
}

/** El reto de la semana de `today`: los días que ha practicado cada uno desde el lunes (y desde `since`). */
export function pairWeek(mine: Days, theirs: Days, since: LocalDay, today: LocalDay) {
  const week = weekOf(today);
  const count = (days: Days) => [...days].filter((d) => d >= week && d >= since && d <= today).length;
  const [m, t] = [count(mine), count(theirs)];
  const goal = PAIR_RULES.WEEK_GOAL;
  return { week, mine: m, theirs: t, total: m + t, goal, done: m + t >= goal };
}
