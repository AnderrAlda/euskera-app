/// <reference types="node" />
// Prueba en vivo contra Supabase local (no corre en CI): A felicita a B por un logro y B lo recibe (roadmap P50).
// SUPABASE_URL=… SUPABASE_ANON_KEY=… SUPABASE_SERVICE_ROLE_KEY=… npx vitest run src/social/cheers.live
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { cheer, dismissCheer, follow, publishSummary, receivedCheers, sentCheers } from "./api";
import { nextOccasion } from "./cheers";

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

describe.skipIf(!service)("felicitar en vivo (P50)", () => {
  it("A felicita a B por su racha, una sola vez; B lo recibe, nadie más lo ve y solo B lo quita", async () => {
    const ane = await account("Ane");
    const jon = await account("Jon");
    const miren = await account("Miren");
    const jonProfile = { streak: 9, xp: 300, badges: ["Txinparta"] };
    await publishSummary(jon.sb, jon.user, jonProfile);

    // Sin seguirle no puede felicitarle.
    await expect(cheer(ane.sb, jon.user, "aupa", "racha:7")).rejects.toMatchObject({ code: "42501" });
    await follow(ane.sb, jon.user);
    const occasion = nextOccasion(jonProfile, (await sentCheers(ane.sb, ane.user)).get(jon.user) ?? new Set());
    expect(occasion).toBe("racha:7");
    await cheer(ane.sb, jon.user, "zorionak", occasion!);
    await cheer(ane.sb, jon.user, "aupa", occasion!); // el mismo logro otra vez no hace nada
    await expect(cheer(ane.sb, jon.user, "aupa", "racha:14")).rejects.toMatchObject({ code: "42501" });
    expect(await sentCheers(ane.sb, ane.user)).toEqual(new Map([[jon.user, new Set(["racha:7"])]]));

    const received = await receivedCheers(jon.sb, jon.user);
    expect(received).toEqual([
      { gesture: "zorionak", occasion: "racha:7", created_at: expect.any(String), sender: { id: ane.user, display_name: "Ane", avatar: null } },
    ]);
    expect(await receivedCheers(miren.sb, jon.user)).toEqual([]);
    expect((await miren.sb.from("cheers").select("*")).data).toEqual([]);

    // Quien la manda no la borra; quien la recibe, sí.
    await dismissCheer(ane.sb, jon.user, ane.user, "racha:7");
    expect(await receivedCheers(jon.sb, jon.user)).toHaveLength(1);
    await dismissCheer(jon.sb, jon.user, ane.user, "racha:7");
    expect(await receivedCheers(jon.sb, jon.user)).toEqual([]);
  });
});
