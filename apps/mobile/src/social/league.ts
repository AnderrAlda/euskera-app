// La liga semanal en la app (roadmap P49). La calcula la función edge `liga` en el servidor; aquí solo se pide y se cuenta.
import { addDays, ELITE_TIER, parseLocalDay } from "@euskera/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cuenta, ligas, nombres } from "../ui/nombres";

export type LeagueRow = { id: string; name: string | null; avatar: string | null; xp: number; rank: number; zone: "up" | "down" | "stay"; me: boolean };
export type LastWeek = { week: string; tier: number; rank: number; next: number };
/** `optedOut`: ha salido de las ligas en Privacidad (P54). */
export type League = { week: string; tier: number; joined: boolean; optedOut?: boolean; standings: LeagueRow[]; last: LastWeek | null };

export async function fetchLeague(sb: SupabaseClient): Promise<League> {
  const { data, error } = await sb.functions.invoke<League>("liga", { method: "POST" });
  if (error || !data) throw error ?? new Error("Sin datos");
  return data;
}

export const leagueName = (tier: number) => `${tier >= ELITE_TIER ? nombres.torneo : nombres.liga} ${ligas[tier] ?? ""}`.trim();

/** Días que quedan de la semana que empieza en `week`, contando hoy (entre 1 y 7 aunque el reloj del móvil vaya mal). */
export const daysLeft = (week: string, today: string) =>
  Math.min(7, Math.max(1, Math.round((Date.parse(addDays(parseLocalDay(week), 7)) - Date.parse(today)) / 86_400_000)));

const ZONE = { up: ", zona de ascenso", down: ", zona de descenso", stay: "" } as const;

export const rowLabel = (r: LeagueRow) => `Puesto ${r.rank}, ${r.me ? "tú" : (r.name ?? "Sin nombre")}, ${cuenta.xp(r.xp)}${ZONE[r.zone]}`;

export function lastWeekText(last: LastWeek | null, week: string) {
  if (!last || addDays(parseLocalDay(last.week), 7) !== week) return null;
  const move = last.next > last.tier ? `subes a ${leagueName(last.next)}` : last.next < last.tier ? `bajas a ${leagueName(last.next)}` : "sigues en ella";
  return `La semana pasada quedaste ${last.rank}.º en ${leagueName(last.tier)} y ${move}.`;
}
