// Duelos en Supabase (roadmap P52). Quién ve y quién hace qué lo decide el servidor (RLS en
// supabase/migrations/20261215000100_duels.sql); el tiempo real es Supabase Realtime (postgres_changes) con esas políticas.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Answer, Duel, Question } from "./duel";

export type Player = { id: string; display_name: string | null; avatar: string | null };
export type DuelRow = Duel & { challenger_p: Player | null; opponent_p: Player | null };

const COLUMNS =
  "id,challenger,opponent,questions,status,created_at," +
  "challenger_p:profiles!duels_challenger_fkey(id,display_name,avatar),opponent_p:profiles!duels_opponent_fkey(id,display_name,avatar)";
const LIST_LIMIT = 20;

function ok<T>({ data, error }: { data: T | null; error: unknown }): T {
  if (error) throw error;
  return data as T;
}

/** Reta a `opponent` (alguien a quien sigues). Devuelve el id del duelo. Un reto pendiente por pareja: 23505. */
export async function challenge(sb: SupabaseClient, opponent: string, questions: Question[]): Promise<string> {
  return (ok(await sb.from("duels").insert({ opponent, questions }).select("id").single()) as { id: string }).id;
}

/** Los duelos en los que estoy, del más nuevo al más viejo. */
export const myDuels = async (sb: SupabaseClient): Promise<DuelRow[]> =>
  ok(await sb.from("duels").select(COLUMNS).order("created_at", { ascending: false }).limit(LIST_LIMIT)) as unknown as DuelRow[];

export const respond = async (sb: SupabaseClient, id: string, accept: boolean) =>
  ok(await sb.from("duels").update({ status: accept ? "active" : "declined" }).eq("id", id));

export async function loadDuel(sb: SupabaseClient, id: string): Promise<{ duel: DuelRow | null; answers: Answer[] }> {
  const [duel, answers] = await Promise.all([
    sb.from("duels").select(COLUMNS).eq("id", id).maybeSingle(),
    sb.from("duel_answers").select("player,q,correct,ms").eq("duel", id),
  ]);
  return { duel: ok(duel) as unknown as DuelRow | null, answers: ok(answers) as Answer[] };
}

/** Responde a la pregunta `q`; el servidor corrige y devuelve si acertó. */
export const answer = async (sb: SupabaseClient, duel: string, q: number, choice: number, ms: number): Promise<boolean> =>
  (ok(await sb.from("duel_answers").insert({ duel, q, choice, ms }).select("correct").single()) as { correct: boolean }).correct;

/**
 * Avisa de cada cambio del duelo o de sus respuestas. `onStatus(true)` cuando llegan los cambios: no con el estado
 * SUBSCRIBED del canal, que llega antes, sino con el aviso de sistema de postgres_changes; `onStatus(false)` si se cae.
 */
export function watchDuel(sb: SupabaseClient, id: string, onChange: () => void, onStatus: (live: boolean) => void) {
  const channel = sb
    .channel(`duel:${id}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "duels", filter: `id=eq.${id}` }, onChange)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "duel_answers", filter: `duel=eq.${id}` }, onChange)
    .on("system", {}, (m: { extension?: string; status?: string }) => {
      if (m.extension === "postgres_changes") onStatus(m.status === "ok");
    })
    .subscribe((status) => status !== "SUBSCRIBED" && onStatus(false));
  return () => void sb.removeChannel(channel);
}
