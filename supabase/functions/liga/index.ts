// Liga semanal del usuario (roadmap P49, ADR 0002). La llama la app con la sesión del usuario.
// 1. Si su última semana de liga sigue abierta, la cierra: ascensos y descensos para todo su grupo.
// 2. Al terminar su primera lección de la semana entra en un grupo de su liga, salvo que haya salido de las ligas (P54).
// 3. Devuelve la clasificación de su grupo con la XP calculada desde progress_events con packages/core.
// Las tablas de ligas solo se tocan aquí, con service_role; nunca se usa un total que envíe el cliente.
// La semana cambia el lunes a las 00:00 UTC; la XP cuenta por el día local de cada evento.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { addDays, LEAGUE_RULES, settleGroup, weeklyXp, weekOf } from "../_shared/core.js";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

function ok<T>({ data, error }: { data: T | null; error: unknown }): T {
  if (error) throw error;
  return data as T;
}

type Member = { user_id: string; profiles: { display_name: string | null; avatar: string | null; hidden: boolean } | null };
type Outcome = { user: string; xp: number; rank: number; next: number };

const members = async (db: SupabaseClient, group: number) =>
  ok(await db.from("league_members").select("user_id, profiles(display_name, avatar, hidden)").eq("group_id", group)) as unknown as Member[];

/** XP de la semana de cada miembro y el reparto que saldría si la semana acabara ahora. */
async function standings(db: SupabaseClient, users: string[], week: string, tier: number): Promise<Outcome[]> {
  const events = ok(await db.rpc("league_events", { p_users: users, p_week: week })) as { user: string }[];
  const byUser = new Map<string, unknown[]>(users.map((u) => [u, []]));
  for (const e of events) byUser.get(e.user)?.push(e);
  return settleGroup(users.map((u) => ({ user: u, xp: weeklyXp(byUser.get(u), week) })), tier);
}

const rows = (outcome: Outcome[]) => outcome.map((o) => ({ user_id: o.user, xp: o.xp, rank: o.rank, next_tier: o.next }));

async function lastLeague(db: SupabaseClient, me: string, week: string) {
  const query = () =>
    db.from("league_members").select("week, group_id, rank, next_tier, league_groups(tier, settled_at)")
      .eq("user_id", me).lt("week", week).order("week", { ascending: false }).limit(1).maybeSingle();
  type Past = { week: string; group_id: number; rank: number | null; next_tier: number | null; league_groups: { tier: number; settled_at: string | null } };
  let past = ok(await query()) as Past | null;
  if (!past) return null;
  if (!past.league_groups.settled_at) {
    const users = (await members(db, past.group_id)).map((m) => m.user_id);
    const outcome = await standings(db, users, past.week, past.league_groups.tier);
    ok(await db.rpc("league_settle", { p_group: past.group_id, p_results: rows(outcome) }));
    past = ok(await query()) as Past; // si otro miembro lo cerró antes, vale su reparto
  }
  return { week: past.week, tier: past.league_groups.tier, rank: past.rank ?? 0, next: past.next_tier ?? past.league_groups.tier };
}

/** Si ha salido de las ligas (P54), no entra en ningún grupo; al salir, la base ya le quitó de los abiertos. */
const inLeagues = async (db: SupabaseClient, me: string) =>
  (ok(await db.from("profiles").select("leagues").eq("id", me).maybeSingle()) as { leagues: boolean } | null)?.leagues ?? true;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
    const { data } = await db.auth.getUser(token);
    const me = data.user?.id;
    if (!me) return json({ error: "Sin sesión" }, 401);

    const week = weekOf(new Date().toISOString().slice(0, 10));
    const last = await lastLeague(db, me, week);
    let tier: number = last?.next ?? 0;

    const current = ok(
      await db.from("league_members").select("group_id, league_groups(tier)").eq("user_id", me).eq("week", week).maybeSingle(),
    ) as { group_id: number; league_groups: { tier: number } } | null;
    let group = current?.group_id ?? null;
    if (current) tier = current.league_groups.tier;
    else if (!(await inLeagues(db, me))) return json({ week, tier, joined: false, optedOut: true, standings: [], last });
    else {
      const { count, error } = await db.from("progress_events").select("id", { count: "exact", head: true })
        .eq("user_id", me).eq("type", "lesson_done").gte("day", week).lte("day", addDays(week, 6));
      if (error) throw error;
      // null si ha salido de las ligas justo ahora (P54).
      if (count) group = ok(await db.rpc("league_join", { p_user: me, p_week: week, p_tier: tier, p_size: LEAGUE_RULES.GROUP_SIZE })) as number | null;
    }
    if (group === null) return json({ week, tier, joined: false, standings: [], last });

    const people = await members(db, group);
    const outcome = await standings(db, people.map((m) => m.user_id), week, tier);
    ok(await db.rpc("league_scores", { p_group: group, p_scores: rows(outcome) }));
    // Un perfil oculto (P54) sigue compitiendo, pero el resto del grupo no ve su nombre ni su avatar.
    const profile = new Map(people.map((m) => [m.user_id, m.profiles?.hidden && m.user_id !== me ? null : m.profiles]));
    return json({
      week,
      tier,
      joined: true,
      last,
      standings: outcome.map((o) => ({
        id: o.user,
        name: profile.get(o.user)?.display_name ?? null,
        avatar: profile.get(o.user)?.avatar ?? null,
        xp: o.xp,
        rank: o.rank,
        zone: o.next > tier ? "up" : o.next < tier ? "down" : "stay",
        me: o.user === me,
      })),
    });
  } catch (e) {
    console.error(e);
    return json({ error: "No se ha podido cargar la liga" }, 500);
  }
});
