/// <reference types="node" />
// Prueba en vivo contra Supabase local (no corre en CI): dos dispositivos con la misma cuenta convergen y otra cuenta
// no ve nada. SUPABASE_URL=… SUPABASE_ANON_KEY=… SUPABASE_SERVICE_ROLE_KEY=… npx vitest run src/progress/remote.live
import { derive, eventId, instant, parseLocalDay, type EventBody, type ProgressEvent } from "@euskera/core";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { append, migrate, readAll } from "./log";
import { supabaseRemote } from "./remote";
import { open } from "./sqlite.testing";
import { BATCH, pending, syncOnce } from "./sync";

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
  return { sb, user: data.user!.id };
}

async function device() {
  const db = open(join(mkdtempSync(join(tmpdir(), "euskera-app-live-")), "progress.db"));
  await migrate(db);
  return db;
}

const ev = (day: string, body: EventBody): ProgressEvent =>
  ({ ...body, id: eventId(randomUUID()), day: parseLocalDay(day), at: instant(Date.parse(`${day}T10:00:00Z`)) }) as ProgressEvent;

describe.skipIf(!service)("sincronización en vivo", () => {
  it("dos dispositivos con la misma cuenta derivan lo mismo, y otra cuenta no ve nada", async () => {
    const ane = await account();
    const phone = await device();
    const tablet = await device();
    await append(phone, [
      ev("2026-12-08", { type: "lesson_done", lesson: "u_a1_01/l1", xp: 10, perfect: true, combo: 5 }),
      ev("2026-12-09", { type: "lesson_done", lesson: "u_a1_01/l2", xp: 10, perfect: false, combo: 2 }),
      ev("2026-12-09", { type: "answer", verdict: "wrong", words: ["etxe"], tags: [] }),
      ev("2026-12-09", { type: "placement", cefr: "A1", unit: "u_a1_01" }),
      ...Array.from({ length: BATCH + 2 }, () => ev("2026-12-10", { type: "lesson_done", lesson: "u_a1_01/l2", xp: 1, perfect: false, combo: 0 })),
    ]);
    // Más de 4096 bytes de cuerpo: el servidor lo rechaza (check), se queda en el móvil y no bloquea el resto.
    const huge = ev("2026-12-10", { type: "report", exercise: { version: "1", lesson: "u_a1_01/l1", index: 0 }, text: "x".repeat(5000) });
    await append(phone, [huge]);
    await append(tablet, [ev("2026-12-10", { type: "quest_claim", quest: "q", questDay: parseLocalDay("2026-12-10"), coins: 5 })]);

    await syncOnce(phone, ane.user, supabaseRemote(ane.sb, ane.user));
    expect(await syncOnce(tablet, ane.user, supabaseRemote(ane.sb, ane.user))).toHaveLength(BATCH + 6);
    await syncOnce(phone, ane.user, supabaseRemote(ane.sb, ane.user));
    // Una ronda repetida no sube ni baja nada.
    expect(await syncOnce(phone, ane.user, supabaseRemote(ane.sb, ane.user))).toEqual([]);
    expect(await pending(phone)).toEqual([]);

    const day = parseLocalDay("2026-12-10");
    const now = instant(Date.parse("2026-12-10T20:00:00Z"));
    const a = derive(await readAll(phone), day, now);
    expect(a).toMatchObject({ streak: 3, xp: expect.any(Number) });
    expect(derive(await readAll(tablet), day, now)).toEqual(a);
    const { count } = await ane.sb.from("progress_events").select("*", { count: "exact", head: true });
    expect(count).toBe(BATCH + 7);

    const jon = await account();
    const elsewhere = await device();
    expect(await syncOnce(elsewhere, jon.user, supabaseRemote(jon.sb, jon.user))).toEqual([]);
    // Ni con el id de Ane en el filtro.
    expect(await supabaseRemote(jon.sb, ane.user).pull(null, 0, 10)).toEqual([]);
  }, 60_000);
});
