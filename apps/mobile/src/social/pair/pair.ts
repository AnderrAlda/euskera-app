// Racha compartida (roadmap P51): de una pareja y sus días de práctica a lo que se enseña. Sin React Native: se prueba en Node.
import { pairWeek, sharedStreak, type LocalDay } from "@euskera/core";
import { localDay } from "../../progress/log";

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

/** La racha compartida y el reto de la semana de una pareja aceptada, vistos por `me` el día `today`. */
export function pairStatus(p: Pair, days: readonly PairDay[], me: string, today: LocalDay) {
  // Desde el día local (de este dispositivo) en que se aceptó: el servidor da un día de más por la zona horaria.
  const since = localDay(new Date(p.started_at ?? Date.now()));
  const of = (mine: boolean) => new Set(days.filter((d) => (d.user_id === me) === mine).map((d) => d.day as LocalDay));
  const [mine, theirs] = [of(true), of(false)];
  return {
    streak: sharedStreak(mine, theirs, since, today),
    week: pairWeek(mine, theirs, since, today),
    /** Quién ha practicado ya hoy. */
    today: { mine: mine.has(today), theirs: theirs.has(today) },
  };
}
export type PairStatus = ReturnType<typeof pairStatus>;
