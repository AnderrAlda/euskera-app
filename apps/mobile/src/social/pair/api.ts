// Racha compartida en Supabase (roadmap P51). Quién ve y quién hace qué lo decide el servidor (RLS y pair_days en
// supabase/migrations/20261222000100_streak_pairs.sql).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Pair, PairDay } from "./pair";

const COLUMNS =
  "id,inviter,partner,status,started_at," +
  "inviter_p:profiles!streak_pairs_inviter_fkey(id,display_name,avatar),partner_p:profiles!streak_pairs_partner_fkey(id,display_name,avatar)";

function ok<T>({ data, error }: { data: T | null; error: unknown }): T {
  if (error) throw error;
  return data as T;
}

/** Invita a `partner` (alguien a quien sigues). Una pareja por dúo: 23505. */
export const invitePair = async (sb: SupabaseClient, partner: string) => ok(await sb.from("streak_pairs").insert({ partner }));

/** Las parejas en las que estoy (pendientes y aceptadas), de la más antigua a la más nueva. */
export const myPairs = async (sb: SupabaseClient): Promise<Pair[]> =>
  ok(await sb.from("streak_pairs").select(COLUMNS).order("created_at")) as unknown as Pair[];

export const acceptPair = async (sb: SupabaseClient, id: string) => ok(await sb.from("streak_pairs").update({ status: "active" }).eq("id", id));

/** Rechazar una invitación o terminar una racha compartida. */
export const endPair = async (sb: SupabaseClient, id: string) => ok(await sb.from("streak_pairs").delete().eq("id", id));

/** Los días con práctica de los dos, desde que empezó la pareja. */
export const pairDays = async (sb: SupabaseClient, id: string): Promise<PairDay[]> =>
  ok(await sb.rpc("pair_days", { p_pair: id })) as PairDay[];
