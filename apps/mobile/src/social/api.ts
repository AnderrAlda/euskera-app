// Amigos en Supabase (roadmap P48): perfil público, buscar, seguir e invitar. Sin React Native: se prueba en vivo en Node.
// Quién ve qué lo decide el servidor (RLS y permisos por columna); aquí solo se piden las columnas públicas.
import type { SupabaseClient } from "@supabase/supabase-js";
import { namePattern, PUBLIC_COLUMNS, type PublicProfile, type Summary } from "./profile";

const SEARCH_LIMIT = 20;

function ok<T>({ data, error }: { data: T | null; error: unknown }): T {
  if (error) throw error;
  return data as T;
}

export const publishSummary = async (sb: SupabaseClient, me: string, summary: Summary) =>
  ok(await sb.from("profiles").update(summary).eq("id", me));

/** Muestra (`reason`) u oculta (`null`) el motivo para aprender en el perfil público. */
export const setReason = async (sb: SupabaseClient, me: string, reason: string | null) =>
  ok(await sb.from("profiles").update({ reason }).eq("id", me));

export const profile = async (sb: SupabaseClient, id: string): Promise<PublicProfile | null> =>
  ok(await sb.from("profiles").select(PUBLIC_COLUMNS).eq("id", id).maybeSingle<PublicProfile>());

export async function search(sb: SupabaseClient, me: string, query: string): Promise<PublicProfile[]> {
  const pattern = namePattern(query);
  if (!pattern) return [];
  return ok(
    await sb.from("profiles").select(PUBLIC_COLUMNS).ilike("display_name", pattern).neq("id", me).order("display_name").limit(SEARCH_LIMIT),
  ) as unknown as PublicProfile[];
}

/** Los perfiles a los que sigue `me`, del más reciente al más antiguo. */
export async function following(sb: SupabaseClient, me: string): Promise<PublicProfile[]> {
  const rows = ok(
    await sb.from("follows").select(`profile:profiles!follows_followee_fkey(${PUBLIC_COLUMNS})`).eq("follower", me).order("created_at", { ascending: false }),
  ) as unknown as { profile: PublicProfile | null }[];
  return rows.flatMap((r) => (r.profile ? [r.profile] : []));
}

/** Seguir dos veces no es un error: el segundo no hace nada. */
export const follow = async (sb: SupabaseClient, id: string) =>
  ok(await sb.from("follows").upsert({ followee: id }, { onConflict: "follower,followee", ignoreDuplicates: true }));

export const unfollow = async (sb: SupabaseClient, me: string, id: string) =>
  ok(await sb.from("follows").delete().eq("follower", me).eq("followee", id));

export const myInviteCode = async (sb: SupabaseClient) => ok(await sb.rpc("my_invite_code")) as string | null;

export async function byInvite(sb: SupabaseClient, code: string): Promise<PublicProfile | null> {
  const id = ok(await sb.rpc("profile_by_invite", { code })) as string | null;
  return id ? profile(sb, id) : null;
}
