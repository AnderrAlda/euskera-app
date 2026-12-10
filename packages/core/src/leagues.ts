// Ligas semanales (roadmap P49). El servidor las calcula con este módulo a partir de los eventos (ADR 0002 y 0005),
// nunca a partir de un total que envíe el cliente. Los nombres de las ligas viven en la app (ui/nombres.ts).
import { addDays, counted, instant, type LocalDay, type ProgressEvent } from "./events";
import { lessonXp, RULES } from "./rewards";

export const LEAGUE_RULES = {
  GROUP_SIZE: 30,
  /** Las ligas normales van de 0 a TIERS - 2; la última (TIERS - 1) es el torneo de élite. */
  TIERS: 7,
  PROMOTE: 7,
  /** Desde la liga más alta solo suben al torneo los primeros. */
  ELITE_PROMOTE: 3,
  DEMOTE: 5,
  /** Tope contra eventos fabricados: más lecciones al día no suman en la liga. */
  MAX_LESSONS_PER_DAY: 40,
} as const;

export const ELITE_TIER = LEAGUE_RULES.TIERS - 1;

/** El lunes de la semana del día (la semana va de lunes a domingo, por el día local del evento). */
export function weekOf(day: LocalDay): LocalDay {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay(); // 0 = domingo
  return addDays(day, -((weekday + 6) % 7));
}

/**
 * La XP que ganó un usuario en la semana que empieza en `week`, con las reglas de `derive` (duplicados, reinicio,
 * potenciadores que no se acumulan). Basta con los eventos de la semana y del día anterior (un potenciador del
 * domingo por la noche alcanza al lunes). No comprueba el saldo de cada potenciador, que exigiría un año de
 * eventos por grupo: un gasto anulado por `derive` (doble gasto sin monedas) aquí sí cuenta.
 * Lo que declara cada lección se acota (XP base entre 0 y RULES.LESSON_XP, que es lo que manda la app) y solo cuentan
 * MAX_LESSONS_PER_DAY lecciones al día: un evento roto o inflado no rompe la liga ni la gana.
 */
export function weeklyXp(log: readonly ProgressEvent[], week: LocalDay): number {
  const events = counted(log);
  const end = addDays(week, 6);
  const perDay = new Map<string, number>();
  const lessons = events
    .filter((e): e is Lesson => e.type === "lesson_done" && e.day >= week && e.day <= end)
    .sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1))
    .filter((l) => perDay.set(l.day, (perDay.get(l.day) ?? 0) + 1).get(l.day)! <= LEAGUE_RULES.MAX_LESSONS_PER_DAY)
    .map((l) => ({ ...l, xp: bounded(l.xp, RULES.LESSON_XP), perfect: l.perfect === true, combo: bounded(l.combo, 1000) }));
  const boosts = events.filter((e): e is Extract<ProgressEvent, { type: "spend" }> => e.type === "spend" && e.item === "xp_boost");
  return lessonXp(lessons, boosts, instant(0)).xp;
}

type Lesson = Extract<ProgressEvent, { type: "lesson_done" }>;
const bounded = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0);

export type Standing = { user: string; xp: number };
export type Ranked = Standing & { rank: number };
export type Outcome = Ranked & { next: number };

/** Más XP primero; a igualdad, por id, para que el orden no dependa de quién pregunta. */
export const rankGroup = (group: readonly Standing[]): Ranked[] =>
  [...group].sort((a, b) => b.xp - a.xp || (a.user < b.user ? -1 : a.user > b.user ? 1 : 0)).map((s, i) => ({ ...s, rank: i + 1 }));

/**
 * El reparto al cerrar la semana. Suben los PROMOTE primeros con XP (desde la liga más alta, los ELITE_PROMOTE
 * primeros al torneo; del torneo no se sube). Bajan los DEMOTE últimos si el grupo da para ello
 * (nunca alguien que habría subido) y quien no ganó XP. De la liga 0 no se baja.
 */
export function settleGroup(group: readonly Standing[], tier: number): Outcome[] {
  const { PROMOTE, ELITE_PROMOTE, DEMOTE } = LEAGUE_RULES;
  const up = tier >= ELITE_TIER ? 0 : tier === ELITE_TIER - 1 ? ELITE_PROMOTE : PROMOTE;
  const ranked = rankGroup(group);
  const lastSafe = Math.max(ranked.length - DEMOTE, PROMOTE);
  return ranked.map((r) => {
    const next =
      r.rank <= up && r.xp > 0 ? tier + 1 : tier > 0 && (r.rank > lastSafe || r.xp === 0) ? tier - 1 : tier;
    return { ...r, next };
  });
}
