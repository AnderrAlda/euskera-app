/// <reference types="node" />
// Prueba en vivo contra Supabase local con Realtime (no corre en CI): un duelo completo entre dos cuentas (roadmap P52).
// SUPABASE_URL=… SUPABASE_ANON_KEY=… SUPABASE_SERVICE_ROLE_KEY=… npx vitest run src/social/duel/duel.live
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import pack from "../../course/packs/A1.json";
import { follow } from "../api";
import { answer, challenge, loadDuel, myDuels, respond, watchDuel } from "./api";
import { duelQuestions, score } from "./duel";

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

/** Cuenta los avisos de Realtime de un duelo y espera a que llegue uno más. */
async function watcher(sb: Awaited<ReturnType<typeof account>>["sb"], id: string) {
  let n = 0;
  let live!: () => void;
  const ready = new Promise<void>((r) => (live = r));
  const stop = watchDuel(sb, id, () => n++, (on) => on && live());
  await ready;
  const next = async () => {
    const before = n;
    await expect.poll(() => n, { timeout: 5000 }).toBeGreaterThan(before);
  };
  return { next, stop };
}

describe.skipIf(!service)("duelo en vivo (P52)", () => {
  it("Ane reta a Jon, Jon acepta, responden y cada uno se entera al momento de lo que hace el otro", async () => {
    const [ane, jon, miren] = await Promise.all([account("Ane"), account("Jon"), account("Miren")]);
    const questions = duelQuestions(pack as never);

    await expect(challenge(ane.sb, jon.user, questions)).rejects.toMatchObject({ code: "42501" });
    await follow(ane.sb, jon.user);
    const id = await challenge(ane.sb, jon.user, questions);
    expect((await myDuels(jon.sb)).map((d) => [d.id, d.status, d.challenger_p?.display_name])).toEqual([[id, "pending", "Ane"]]);
    expect(await myDuels(miren.sb)).toEqual([]);

    const aneSees = await watcher(ane.sb, id);
    const jonSees = await watcher(jon.sb, id);
    const mirenSees = await watcher(miren.sb, id);

    await respond(ane.sb, id, true); // solo el retado acepta: no cambia nada
    expect((await loadDuel(jon.sb, id)).duel?.status).toBe("pending");
    await respond(jon.sb, id, true);
    await aneSees.next();
    expect((await loadDuel(ane.sb, id)).duel?.status).toBe("active");

    // El servidor corrige, una vez por pregunta, y el otro se entera por Realtime.
    const k = questions[0].answer;
    expect(await answer(ane.sb, id, 0, k, 1500)).toBe(true);
    await jonSees.next();
    await expect(answer(ane.sb, id, 0, k, 1)).rejects.toMatchObject({ code: "23505" });
    expect(await answer(jon.sb, id, 0, (k + 1) % questions[0].options.length, 900)).toBe(false);
    await aneSees.next();
    await expect(answer(miren.sb, id, 1, 0, 1)).rejects.toBeTruthy();

    for (let q = 1; q < questions.length; q++) {
      await answer(ane.sb, id, q, questions[q].answer, 1000);
      await answer(jon.sb, id, q, questions[q].answer, 1000);
    }
    const [a, j] = await Promise.all([loadDuel(ane.sb, id), loadDuel(jon.sb, id)]);
    expect(score(a.duel!, a.answers, ane.user)).toMatchObject({ done: true, outcome: "win", me: { correct: 5 }, them: { correct: 4 } });
    expect(score(j.duel!, j.answers, jon.user)).toMatchObject({ done: true, outcome: "lose" });
    expect((await loadDuel(miren.sb, id)).duel).toBeNull();

    // Miren no ha recibido nada de un duelo que no es suyo.
    await expect(mirenSees.next()).rejects.toBeTruthy();
    for (const w of [aneSees, jonSees, mirenSees]) w.stop();
  }, 60_000);
});
