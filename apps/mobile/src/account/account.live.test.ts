/// <reference types="node" />
// Prueba en vivo contra Supabase local (no corre en CI): perfil, exportar y borrar la cuenta (roadmap P43).
// SUPABASE_URL=… SUPABASE_ANON_KEY=… SUPABASE_SERVICE_ROLE_KEY=… npx vitest run src/account/account.live
import { eventId, instant, parseLocalDay, type EventBody, type ProgressEvent } from "@euskera/core";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { append, migrate } from "../progress/log";
import { supabaseRemote } from "../progress/remote";
import { open } from "../progress/sqlite.testing";
import { syncOnce } from "../progress/sync";
import { buildExport, serverEvents } from "./data";
import { photoPath, photoUrl, removePhoto, uploadPhoto } from "./photo";

const url = process.env.SUPABASE_URL;
const anon = process.env.SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;

async function account() {
  const admin = createClient(url!, service!, { auth: { persistSession: false } });
  const email = `live-${randomUUID()}@test.local`;
  const password = randomUUID();
  const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const sb = createClient(url!, anon!, { auth: { persistSession: false } });
  const { data, error: e2 } = await sb.auth.signInWithPassword({ email, password });
  if (e2) throw e2;
  return { sb, admin, email, user: data.user!.id };
}

async function device(events: ProgressEvent[]) {
  const db = open(join(mkdtempSync(join(tmpdir(), "euskera-app-live-")), "progress.db"));
  await migrate(db);
  await append(db, events);
  return db;
}

const ev = (body: EventBody): ProgressEvent =>
  ({ ...body, id: eventId(randomUUID()), day: parseLocalDay("2026-12-10"), at: instant(Date.now()) }) as ProgressEvent;

describe.skipIf(!service)("cuenta en vivo (P43)", () => {
  it("edita el perfil, exporta todos los eventos y el borrado deja la base sin datos del usuario", async () => {
    const ane = await account();
    const jon = await account();
    const mine = [ev({ type: "lesson_done", lesson: "u_a1_01/l1", xp: 10, perfect: true, combo: 3 }), ev({ type: "reset" })];
    await syncOnce(await device(mine), ane.user, supabaseRemote(ane.sb, ane.user));
    await syncOnce(await device([ev({ type: "placement", cefr: "A2", unit: "u_a2_01" })]), jon.user, supabaseRemote(jon.sb, jon.user));

    const { error: e1 } = await ane.sb.from("profiles").update({ display_name: "Ane", avatar: "katua" }).eq("id", ane.user);
    expect(e1).toBeNull();
    // RLS: no puede cambiar el perfil de otro (el update no toca ninguna fila).
    await ane.sb.from("profiles").update({ display_name: "Pirata" }).eq("id", jon.user);
    const { data: jonProfile } = await ane.admin.from("profiles").select("display_name").eq("id", jon.user).single();
    expect(jonProfile!.display_name).toBeNull();

    const server = await serverEvents(supabaseRemote(ane.sb, ane.user));
    const data = buildExport({ local: [], server, account: { email: ane.email, displayName: "Ane", avatar: "katua" }, preferences: null, at: new Date() });
    expect(new Set(data.events.map((e) => e.id))).toEqual(new Set(mine.map((e) => e.id)));
    expect(data.events.map((e) => e.type).sort()).toEqual(["lesson_done", "reset"]);

    const { error: e2 } = await ane.sb.rpc("delete_account");
    expect(e2).toBeNull();
    const count = async (table: string, column: string, id: string) =>
      (await ane.admin.from(table).select("*", { count: "exact", head: true }).eq(column, id)).count;
    expect(await count("progress_events", "user_id", ane.user)).toBe(0);
    expect(await count("profiles", "id", ane.user)).toBe(0);
    expect((await ane.admin.auth.admin.getUserById(ane.user)).data.user).toBeNull();
    expect(await count("progress_events", "user_id", jon.user)).toBe(1);
    expect(await count("profiles", "id", jon.user)).toBe(1);
  });

  it("#133: la foto se sube a su carpeta, la ven otros, y borrar la cuenta exige y hace desaparecer la foto del bucket", async () => {
    const ane = await account();
    const jon = await account();
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 0xff, 0xd9]);
    await uploadPhoto(ane.sb, ane.user, jpeg);
    await uploadPhoto(ane.sb, ane.user, jpeg); // upsert: cambiarla sobrescribe
    expect(await photoUrl(jon.sb, ane.user)).toBeNull(); // mientras no sea su avatar, solo la ve ella
    expect((await ane.sb.from("profiles").update({ avatar: "argazkia" }).eq("id", ane.user)).error).toBeNull();
    // Jon no puede escribir en la carpeta de Ane ni subir otra cosa en la suya.
    expect((await jon.sb.storage.from("avatars").upload(photoPath(ane.user), jpeg, { contentType: "image/jpeg", upsert: true })).error).not.toBeNull();
    expect((await jon.sb.storage.from("avatars").upload(`${jon.user}/otra.jpg`, jpeg, { contentType: "image/jpeg" })).error).not.toBeNull();
    expect((await jon.sb.storage.from("avatars").upload(`${jon.user}/avatar.jpg`, new Uint8Array([1]), { contentType: "image/png" })).error).not.toBeNull();
    // Jon ve la foto de Ane (perfil visible); sin sesión, no.
    const seen = await photoUrl(jon.sb, ane.user);
    expect(seen).toBeTruthy();
    expect(new Uint8Array(await (await fetch(seen!)).arrayBuffer())).toEqual(jpeg);
    const nobody = createClient(url!, anon!, { auth: { persistSession: false } });
    expect((await nobody.storage.from("avatars").createSignedUrl(photoPath(ane.user), 60)).error).not.toBeNull();
    // Si Jon intenta borrarla, no pasa nada.
    await removePhoto(jon.sb, ane.user);
    const list = async () => (await ane.admin.storage.from("avatars").list(ane.user)).data!.map((o) => o.name);
    expect(await list()).toEqual(["avatar.jpg"]);

    // Con la foto dentro, la cuenta no se borra; tras borrarla (lo que hace la app), sí, y el bucket queda vacío.
    expect((await ane.sb.rpc("delete_account")).error?.message).toBe("borra antes la foto de perfil");
    await removePhoto(ane.sb, ane.user);
    expect((await ane.sb.rpc("delete_account")).error).toBeNull();
    expect(await list()).toEqual([]);
    expect((await ane.admin.auth.admin.getUserById(ane.user)).data.user).toBeNull();
  });
});
