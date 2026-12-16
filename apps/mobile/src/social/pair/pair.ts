// Racha compartida (roadmap P51): de una pareja y sus días de práctica a lo que se enseña. Sin React Native: se prueba en Node.
import { pairWeek, sharedStreak, type LocalDay, type ProgressEvent } from "@euskera/core";

export type Player = { id: string; display_name: string | null; avatar: string | null };
export type Pair = {
  id: string;
  inviter: string;
  partner: string;
  status: "pending" | "active";
  started_at: string | null;
  inviter_p: Player | null;
  partner_p: Player | null;
};
export type PairDay = { user_id: string; day: string };

/** La otra persona de la pareja (null si oculta su perfil, P54) y su id. */
export const other = (p: Pair, me: string) => (p.inviter === me ? { id: p.partner, player: p.partner_p } : { id: p.inviter, player: p.inviter_p });

/** Los días con una lección o una práctica terminada en el registro de este dispositivo (lo mismo que cuenta pair_days). */
export const practisedDays = (log: readonly ProgressEvent[]): ReadonlySet<LocalDay> =>
  new Set(log.filter((e) => e.type === "lesson_done" || e.type === "practice_done").map((e) => e.day));

/**
 * La racha compartida y el reto de la semana de una pareja aceptada, vistos por `me` el día `today`. `here` son los
 * días propios de este dispositivo: lo que aún no se ha sincronizado cuenta ya.
 */
export function pairStatus(p: Pair, days: readonly PairDay[], me: string, today: LocalDay, here: ReadonlySet<LocalDay> = new Set()) {
  // Desde el día (UTC) en que se aceptó, igual en los dos dispositivos; el servidor da un día más por las zonas horarias.
  const since = (p.started_at ?? new Date().toISOString()).slice(0, 10) as LocalDay;
  const of = (mine: boolean) => new Set(days.filter((d) => (d.user_id === me) === mine).map((d) => d.day as LocalDay));
  const [mine, theirs] = [new Set([...of(true), ...here]), of(false)];
  return {
    streak: sharedStreak(mine, theirs, since, today),
    week: pairWeek(mine, theirs, since, today),
    /** Quién ha practicado ya hoy. */
    today: { mine: mine.has(today), theirs: theirs.has(today) },
  };
}
export type PairStatus = ReturnType<typeof pairStatus>;
