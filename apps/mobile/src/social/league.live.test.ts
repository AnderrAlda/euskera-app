/// <reference types="node" />
// Prueba en vivo de la función edge `liga` contra Supabase local (no corre en CI; roadmap P49).
// Arranca Supabase sin excluir edge-runtime, kong, auth ni postgrest, y luego
// SUPABASE_URL=… SUPABASE_ANON_KEY=… SUPABASE_SERVICE_ROLE_KEY=… npx vitest run src/social/league.live
import { addDays, eventId, instant, parseLocalDay, weekOf, type ProgressEvent } from "@euskera/core";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { toRow } from "../progress/sync";
import { fetchLeague } from "./league";

const url = process.env.SUPABASE_URL;
const anon = process.env.SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;

async function account(name: string) {
  const admin = createClient(url!, service!, { auth: { persistSession: false } });
  const email = `live-${randomUUID()}@test.local`;
  const password = randomUUID();
  const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const sb = createClient(url!, anon!, { auth: { persistSession: false } });
  const { data, error: e2 } = await sb.auth.signInWithPassword({ email, password });
  if (e2) throw e2;
  const user = data.user!.id;
  await sb.from("profiles").update({ display_name: name }).eq("id", user);
  return { sb, user };
}

const today = parseLocalDay(new Date().toISOString().slice(0, 10));
const week = weekOf(today);
const lastWeek = addDays(week, -7);
let n = 0;
const at = (day: string) => instant(Date.parse(`${day}T00:00:00Z`) + 60_000 * ++n);
const lesson = (day: string, xp = 10): ProgressEvent =>
  ({ id: eventId(randomUUID()), day: parseLocalDay(day), at: at(day), type: "lesson_done", lesson: "u_a1_01/l1", xp, perfect: false, combo: 0 });
const boost = (day: string): ProgressEvent => ({ id: eventId(randomUUID()), day: parseLocalDay(day), at: at(day), type: "spend", item: "xp_boost", coins: 40 });
async function push(sb: SupabaseClient, events: ProgressEvent[]) {
  const { error } = await sb.from("progress_events").insert(events.map(toRow));
  if (error) throw error;
}

describe.skipIf(!service)("liga en vivo (P49)", () => {
  it("entra con su primera lección, ve su grupo con la XP de los eventos y cierra la semana anterior", async () => {
    const ane = await account("Ane");
    const jon = await account("Jon");
    const miren = await account("Miren");

    // Sin lecciones esta semana no entra en ningún grupo.
    expect(await fetchLeague(ane.sb)).toMatchObject({ week, tier: 0, joined: false, standings: [], last: null });

    await push(ane.sb, [lesson(today), lesson(today), lesson(today), lesson(addDays(week, -1))]);
    await push(jon.sb, [boost(today), lesson(today), { ...lesson(today), xp: "abc" } as unknown as ProgressEvent]);
    // El total que declara el perfil no cuenta.
    await ane.sb.from("profiles").update({ xp: 99999 }).eq("id", ane.user);

    const a = await fetchLeague(ane.sb);
    expect(a.joined).toBe(true);
    expect(a.standings.map((r) => [r.name, r.xp, r.rank, r.me])).toContainEqual(["Ane", 30, expect.any(Number), true]);
    const j = await fetchLeague(jon.sb);
    const mine = j.standings.find((r) => r.me)!;
    expect(mine).toMatchObject({ name: "Jon", xp: 20 });
    expect(j.standings.some((r) => r.name === "Ane" && !r.me && r.xp === 30)).toBe(true); // mismo grupo
    expect((await fetchLeague(jon.sb)).standings.filter((r) => r.me)).toHaveLength(1); // volver a pedir no duplica

    // Nadie lee las tablas de ligas directamente.
    expect((await ane.sb.from("league_members").select("*")).error?.code).toBe("42501");
    expect((await ane.sb.rpc("league_join", { p_user: ane.user, p_week: week, p_tier: 6, p_size: 30 })).error).not.toBeNull();

    // La semana pasada Miren estaba sola en la liga 2 y ganó XP: al volver se cierra su grupo y sube.
    const admin = createClient(url!, service!, { auth: { persistSession: false } });
    const { data: g, error } = await admin.from("league_groups").insert({ week: lastWeek, tier: 2 }).select("id").single();
    if (error) throw error;
    await admin.from("league_members").insert({ user_id: miren.user, week: lastWeek, group_id: g.id });
    await push(miren.sb, [lesson(addDays(lastWeek, 2))]);
    const m = await fetchLeague(miren.sb);
    expect(m).toMatchObject({ week, tier: 3, joined: false, last: { week: lastWeek, tier: 2, rank: 1, next: 3 } });
    const { data: settled } = await admin.from("league_members").select("xp, rank, next_tier").eq("user_id", miren.user).single();
    expect(settled).toEqual({ xp: 10, rank: 1, next_tier: 3 });
  });
});
