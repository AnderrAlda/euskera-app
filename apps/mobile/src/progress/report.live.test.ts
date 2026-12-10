/// <reference types="node" />
// Prueba en vivo contra Supabase local (no corre en CI): un reporte hecho en la app llega a public.reports (P47).
// SUPABASE_URL=… SUPABASE_ANON_KEY=… SUPABASE_SERVICE_ROLE_KEY=… npx vitest run src/progress/report.live
import { eventId, instant, parseLocalDay, reportEvent, supportEvent, type ProgressEvent } from "@euskera/core";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { append, migrate } from "./log";
import { supabaseRemote } from "./remote";
import { open } from "./sqlite.testing";
import { syncOnce } from "./sync";

const url = process.env.SUPABASE_URL;
const anon = process.env.SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;

describe.skipIf(!service)("reportes en vivo", () => {
  it("el reporte que sincroniza la app aparece en la tabla de reportes, y el usuario no la lee", async () => {
    const admin = createClient(url!, service!, { auth: { persistSession: false } });
    const email = `live-${randomUUID()}@test.local`;
    const password = randomUUID();
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (created.error) throw created.error;
    const sb = createClient(url!, anon!, { auth: { persistSession: false } });
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    const user = data.user!.id;

    const db = open(join(mkdtempSync(join(tmpdir(), "euskera-app-live-")), "progress.db"));
    await migrate(db);
    // Lo mismo que guarda lesson/Report.tsx al enviar el formulario.
    const report = {
      ...reportEvent({ version: "abc123", lesson: "u_a1_01/l1", index: 3 }, "  «Kafe bat» también debería valer  "),
      id: eventId(randomUUID()),
      day: parseLocalDay("2026-12-10"),
      at: instant(Date.parse("2026-12-10T10:00:00Z")),
    } as ProgressEvent;
    // Lo que guarda help/HelpScreen.tsx (P82): un fallo de contenido escrito desde la ayuda.
    const help = {
      ...supportEvent("contenido", "En la lección 2 «Egun on» sale sin tilde de cierre"),
      id: eventId(randomUUID()),
      day: parseLocalDay("2026-12-12"),
      at: instant(Date.parse("2026-12-12T09:00:00Z")),
    } as ProgressEvent;
    await append(db, [report, help]);
    await syncOnce(db, user, supabaseRemote(sb, user));
    await syncOnce(db, user, supabaseRemote(sb, user)); // reenviar no duplica

    const rows = await admin
      .from("reports")
      .select("event_id, topic, pack_version, lesson, exercise_index, text, status")
      .eq("user_id", user)
      .order("reported_at");
    expect(rows.error).toBeNull();
    expect(rows.data).toEqual([
      { event_id: report.id, topic: "contenido", pack_version: "abc123", lesson: "u_a1_01/l1", exercise_index: 3, text: "«Kafe bat» también debería valer", status: "nuevo" },
      { event_id: help.id, topic: "contenido", pack_version: null, lesson: null, exercise_index: null, text: "En la lección 2 «Egun on» sale sin tilde de cierre", status: "nuevo" },
    ]);
    console.log("public.reports:", JSON.stringify(rows.data));

    const mine = await sb.from("reports").select("*");
    expect(mine.error?.code).toBe("42501");

    await admin.auth.admin.deleteUser(user);
    expect((await admin.from("reports").select("event_id").eq("user_id", user)).data).toEqual([]);
  });
});
