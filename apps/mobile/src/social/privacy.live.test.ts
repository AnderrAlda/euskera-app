/// <reference types="node" />
// Prueba en vivo de la privacidad social (P54) con dos cuentas contra Supabase local (no corre en CI).
// Arranca Supabase sin excluir edge-runtime, kong, auth ni postgrest, y luego
// SUPABASE_URL=… SUPABASE_ANON_KEY=… SUPABASE_SERVICE_ROLE_KEY=… npx vitest run src/social/privacy.live
import { eventId, instant, parseLocalDay, type ProgressEvent } from "@euskera/core";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { toRow } from "../progress/sync";
import { byInvite, follow, following, myInviteCode, privacy, profile, search, setPrivacy } from "./api";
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
const lesson = (): ProgressEvent =>
  ({ id: eventId(randomUUID()), day: today, at: instant(Date.now()), type: "lesson_done", lesson: "u_a1_01/l1", xp: 10, perfect: false, combo: 0 });

describe.skipIf(!service)("privacidad social en vivo (P54)", () => {
  it("un perfil oculto no aparece en las búsquedas y quien sale de las ligas deja su plaza", async () => {
    const tag = randomUUID().slice(0, 6);
    const ane = await account(`Ane ${tag}`);
    const jon = await account(`Jon ${tag}`);
    await follow(ane.sb, jon.user);
    const code = await myInviteCode(jon.sb);

    expect((await search(ane.sb, ane.user, `Jon ${tag}`)).map((p) => p.id)).toEqual([jon.user]);
    expect(await privacy(jon.sb)).toEqual({ hidden: false, leagues: true });

    await setPrivacy(jon.sb, jon.user, { hidden: true });
    expect(await search(ane.sb, ane.user, `Jon ${tag}`)).toEqual([]);
    expect(await profile(ane.sb, jon.user)).toBeNull();
    expect(await byInvite(ane.sb, code!)).toBeNull();
    expect(await following(ane.sb, ane.user)).toEqual([]);
    expect((await profile(jon.sb, jon.user))?.display_name).toBe(`Jon ${tag}`); // su dueño sí se ve
    // Ane no puede volverlo visible.
    await ane.sb.from("profiles").update({ hidden: false }).eq("id", jon.user);
    expect(await privacy(jon.sb)).toEqual({ hidden: true, leagues: true });
    expect((await ane.sb.from("profiles").select("leagues")).error?.code).toBe("42501"); // ni quién salió de las ligas

    // En la liga, un perfil oculto compite sin nombre.
    for (const p of [ane, jon]) {
      const { error } = await p.sb.from("progress_events").insert([toRow(lesson())]);
      if (error) throw error;
    }
    expect((await fetchLeague(jon.sb)).standings.find((r) => r.me)?.name).toBe(`Jon ${tag}`);
    const a = await fetchLeague(ane.sb);
    const jonRow = a.standings.find((r) => r.id === jon.user);
    if (jonRow) expect(jonRow).toMatchObject({ name: null, avatar: null }); // si les tocó el mismo grupo

    // Jon sale de las ligas: deja la plaza y no vuelve a entrar.
    await setPrivacy(jon.sb, jon.user, { leagues: false });
    expect(await fetchLeague(jon.sb)).toMatchObject({ joined: false, optedOut: true, standings: [] });
    expect((await fetchLeague(ane.sb)).standings.some((r) => r.id === jon.user)).toBe(false);

    // Al volver a mostrarlo y a las ligas, todo vuelve.
    await setPrivacy(jon.sb, jon.user, { hidden: false, leagues: true });
    expect((await search(ane.sb, ane.user, `Jon ${tag}`)).map((p) => p.id)).toEqual([jon.user]);
    expect((await following(ane.sb, ane.user)).map((p) => p.id)).toEqual([jon.user]);
    expect((await fetchLeague(jon.sb)).joined).toBe(true);
  });
});
