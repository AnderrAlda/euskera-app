// Ligas semanales (roadmap P49). El servidor las calcula con este módulo a partir de los eventos (ADR 0002 y 0005),
// nunca a partir de un total que envíe el cliente. Los nombres de las ligas viven en la app (ui/nombres.ts).
import { counted } from "./derive";
import { addDays, instant, type LocalDay, type ProgressEvent } from "./events";
import { lessonXp } from "./rewards";

export const LEAGUE_RULES = {
  GROUP_SIZE: 30,
  /** Las ligas normales van de 0 a TIERS - 2; la última (TIERS - 1) es el torneo de élite. */
  TIERS: 7,
  PROMOTE: 7,
  /** Desde la liga más alta solo suben al torneo los primeros. */
  ELITE_PROMOTE: 3,
  DEMOTE: 5,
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
 */
export function weeklyXp(log: readonly ProgressEvent[], week: LocalDay): number {
  const events = counted(log);
  const end = addDays(week, 6);
  const lessons = events.filter(
    (e): e is Extract<ProgressEvent, { type: "lesson_done" }> => e.type === "lesson_done" && e.day >= week && e.day <= end,
  );
  const boosts = events.filter((e): e is Extract<ProgressEvent, { type: "spend" }> => e.type === "spend" && e.item === "xp_boost");
  return lessonXp(lessons, boosts, instant(0)).xp;
}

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
