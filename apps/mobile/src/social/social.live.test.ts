/// <reference types="node" />
// Prueba en vivo contra Supabase local (no corre en CI): A sigue a B desde su enlace de invitación (roadmap P48).
// SUPABASE_URL=… SUPABASE_ANON_KEY=… SUPABASE_SERVICE_ROLE_KEY=… npx vitest run src/social/social.live
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { byInvite, follow, following, myInviteCode, profile, publishSummary, search, setReason, unfollow } from "./api";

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

describe.skipIf(!service)("amigos en vivo (P48)", () => {
  it("A sigue a B desde su enlace, ve su progreso y deja de seguirle; nadie más lo ve", async () => {
    const tag = randomUUID().slice(0, 6);
    const ane = await account(`Ane ${tag}`);
    const jon = await account(`Jon ${tag}`);
    const miren = await account(`Miren ${tag}`);
    await publishSummary(jon.sb, jon.user, { streak: 5, xp: 230, cefr: "A1", level_score: 160, badges: ["Lehen urratsa", "Txinparta"] });
    await setReason(jon.sb, jon.user, "familia");

    const code = await myInviteCode(jon.sb);
    expect(code).toMatch(/^[0-9a-f]{12}$/);
    const invited = await byInvite(ane.sb, code!);
    expect(invited).toEqual({
      id: jon.user, display_name: `Jon ${tag}`, avatar: null, streak: 5, xp: 230, cefr: "A1", level_score: 160,
      badges: ["Lehen urratsa", "Txinparta"], reason: "familia",
    });
    expect(await byInvite(ane.sb, "000000000000")).toBeNull();

    await follow(ane.sb, jon.user);
    await follow(ane.sb, jon.user); // dos toques no fallan
    expect((await following(ane.sb, ane.user)).map((p) => p.id)).toEqual([jon.user]);
    // Jon ve que Ane le sigue; Miren no ve nada de eso.
    expect((await jon.sb.from("follows").select("follower")).data).toEqual([{ follower: ane.user }]);
    expect((await miren.sb.from("follows").select("*")).data).toEqual([]);

    // Buscar por nombre: encuentra a los otros, nunca a una misma.
    expect((await search(miren.sb, miren.user, tag)).map((p) => p.display_name)).toEqual([`Ane ${tag}`, `Jon ${tag}`]);
    expect(await search(miren.sb, miren.user, "%")).toEqual([]);

    // Lo privado del perfil no sale por la API.
    expect((await ane.sb.from("profiles").select("invite_code").eq("id", jon.user)).error).not.toBeNull();
    // Ane no puede cambiar el perfil de Jon (el update no toca ninguna fila).
    await publishSummary(ane.sb, jon.user, { streak: 0, xp: 0, badges: [] });
    expect((await profile(miren.sb, jon.user))!.xp).toBe(230);

    await setReason(jon.sb, jon.user, null);
    expect((await profile(ane.sb, jon.user))!.reason).toBeNull();
    await unfollow(ane.sb, ane.user, jon.user);
    expect(await following(ane.sb, ane.user)).toEqual([]);
  });
});
