/// <reference types="node" />
// Prueba en vivo contra Supabase local (no corre en CI): una racha compartida entre dos cuentas (roadmap P51).
// SUPABASE_URL=… SUPABASE_ANON_KEY=… SUPABASE_SERVICE_ROLE_KEY=… npx vitest run src/social/pair/pair.live
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { localDay } from "../../progress/log";
import { follow } from "../api";
import { acceptPair, endPair, invitePair, myPairs, pairDays } from "./api";
import { pairStatus } from "./pair";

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

async function practise({ sb, user }: Awaited<ReturnType<typeof account>>, day: string) {
  const { error } = await sb.from("progress_events").insert({
    user_id: user, id: randomUUID(), day, at: new Date().toISOString(), type: "lesson_done",
    body: { lesson: "u_a1_01/l1", xp: 10, perfect: false, combo: 0 },
  });
  if (error) throw error;
}

describe.skipIf(!url || !anon || !service)("racha compartida en vivo", () => {
  it("Ane invita a Jon, Jon acepta y la racha sube cuando los dos practican el mismo día", async () => {
    const [ane, jon, miren] = await Promise.all([account("Ane"), account("Jon"), account("Miren")]);
    await follow(ane.sb, jon.user);
    await invitePair(ane.sb, jon.user);
    const [invite] = await myPairs(jon.sb);
    expect(invite).toMatchObject({ inviter: ane.user, partner: jon.user, status: "pending", inviter_p: { display_name: "Ane" } });
    expect(await pairDays(jon.sb, invite.id)).toEqual([]);
    await acceptPair(jon.sb, invite.id);

    const today = localDay(new Date());
    const status = async (who: typeof ane) => {
      const [p] = await myPairs(who.sb);
      return pairStatus(p, await pairDays(who.sb, p.id), who.user, today);
    };
    await practise(ane, today);
    expect((await status(jon)).streak).toBe(0);
    await practise(jon, today);
    expect(await status(ane)).toMatchObject({ streak: 1, week: { total: 2 }, today: { mine: true, theirs: true } });
    expect(await status(jon)).toMatchObject({ streak: 1 });

    expect(await myPairs(miren.sb)).toEqual([]);
    expect(await pairDays(miren.sb, invite.id)).toEqual([]);

    await endPair(ane.sb, invite.id);
    expect(await myPairs(jon.sb)).toEqual([]);
  });
});
