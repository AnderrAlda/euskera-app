// Supabase simulado con page.route (verify-web.sh exporta con EXPO_PUBLIC_SUPABASE_URL=<origen>/supabase).
import { expect, type Page } from "@playwright/test";

export const EMAIL = "ane@example.eus";
export const CODE = "123456";

/** `id`: la cuenta con la que se entra (por defecto, Ane). */
export async function fakeAuth(page: Page, id = "00000000-0000-4000-8000-000000000041") {
  const sent: string[] = [];
  await page.route("**/supabase/auth/v1/otp", async (route) => {
    const body = route.request().postDataJSON();
    sent.push(body.email);
    expect(body.create_user).toBe(true);
    await route.fulfill({ json: {} });
  });
  await page.route("**/supabase/auth/v1/verify", async (route) => {
    const { email, token, type } = route.request().postDataJSON();
    if (token !== CODE || type !== "email")
      return route.fulfill({ status: 403, json: { code: 403, error_code: "otp_expired", msg: "Token has expired or is invalid" } });
    await route.fulfill({
      json: {
        access_token: "e2e-access",
        token_type: "bearer",
        expires_in: 3600,
        refresh_token: "e2e-refresh",
        user: { id, aud: "authenticated", email, app_metadata: {}, user_metadata: {}, created_at: "2026-12-10T00:00:00Z" },
      },
    });
  });
  // El cierre de sesión local avisa al servidor; no hace falta para la prueba.
  await page.route("**/supabase/auth/v1/logout**", (route) => route.fulfill({ status: 204 }));
  return sent;
}


/** Entra con la cuenta de prueba desde /cuenta (con fakeAuth ya puesto). */
export async function signIn(page: Page) {
  await page.goto("/cuenta");
  await page.getByTestId("email-input").fill(EMAIL);
  await page.getByTestId("send-code").click();
  await page.getByTestId("code-input").fill(CODE);
  await page.getByTestId("verify").click();
  await expect(page.getByTestId("signed-in")).toHaveText(`Has entrado como ${EMAIL}`);
}

type Row = { id: string; received_at: string; [k: string]: unknown };

/** La tabla progress_events de una cuenta, compartida entre los navegadores que la usen. `offline` corta la red. */
export function fakeProgressServer() {
  const rows: Row[] = [];
  let clock = Date.now();
  const server = {
    rows,
    offline: false,
    async attach(page: Page) {
      await page.route("**/supabase/rest/v1/progress_events**", async (route) => {
        if (server.offline) return route.abort("internetdisconnected");
        const req = route.request();
        const url = new URL(req.url());
        if (req.method() === "POST") {
          expect(url.searchParams.get("on_conflict")).toBe("user_id,id");
          expect(req.headers()["prefer"]).toContain("resolution=ignore-duplicates");
          for (const r of req.postDataJSON() as Row[])
            if (!rows.some((x) => x.id === r.id)) rows.push({ ...r, received_at: new Date((clock += 1)).toISOString() });
          return route.fulfill({ status: 201, body: "" });
        }
        const since = url.searchParams.get("received_at")?.replace(/^gte\./, "");
        const offset = Number(url.searchParams.get("offset") ?? 0);
        const limit = Number(url.searchParams.get("limit") ?? 1000);
        const page_ = rows.filter((r) => !since || r.received_at >= since).slice(offset, offset + limit);
        return route.fulfill({ json: page_ });
      });
    },
  };
  return server;
}

const DUEL = {
  id: "00000000-0000-4000-8000-0000000000d1",
  challenger: "00000000-0000-4000-8000-000000000041",
  opponent: "00000000-0000-4000-8000-000000000042",
  questions: [{ prompt: "kaixo", options: ["hola", "adiós"], answer: 0 }],
  status: "active",
  created_at: "2026-12-11T11:00:00Z",
  started_at: "2026-12-11T11:01:00Z",
};
const DUEL_ANSWER = { duel: DUEL.id, player: DUEL.challenger, q: 0, choice: 0, correct: true, ms: 1200, created_at: "2026-12-11T11:01:02Z" };
export const FAKE_DUELS = { duels: [DUEL], duelAnswers: [DUEL_ANSWER] };
const PAIR = { id: "e0000000-0000-4000-8000-000000000001", inviter: DUEL.opponent, partner: DUEL.challenger, status: "active", created_at: "2026-12-12T10:00:00Z", started_at: "2026-12-12T10:05:00Z" };
export const FAKE_PAIRS = { streakPairs: [PAIR] };

/** public.profiles de la cuenta de prueba, sus seguimientos y código de invitación (P48), sus felicitaciones (P50), sus duelos (P52), sus rachas compartidas (P51) y la función delete_account. */
export async function fakeProfileServer(page: Page) {
  const state = { profile: { display_name: null as string | null, avatar: null as string | null, hidden: false, leagues: true }, patches: [] as unknown[], deleted: false,
    photo: null as Buffer | null, uploads: [] as { path: string; upsert?: string }[], removed: [] as string[], signed: 0, deletedWithPhoto: false };
  await page.route("**/supabase/rest/v1/profiles**", async (route) => {
    const req = route.request();
    if (req.method() === "PATCH") {
      const body = req.postDataJSON();
      state.patches.push(body);
      Object.assign(state.profile, body);
      return route.fulfill({ status: 204, body: "" });
    }
    const { display_name, avatar } = state.profile; // P54: hidden y leagues no se leen de la tabla, sino con my_privacy()
    const profile = { display_name, avatar };
    const object = (req.headers()["accept"] ?? "").includes("vnd.pgrst.object");
    return route.fulfill({ json: object ? profile : [profile] });
  });
  await page.route("**/supabase/rest/v1/rpc/my_privacy", (route) => {
    const row = { hidden: state.profile.hidden, leagues: state.profile.leagues };
    const object = (route.request().headers()["accept"] ?? "").includes("vnd.pgrst.object");
    return route.fulfill({ json: object ? row : [row] });
  });
  await page.route("**/supabase/rest/v1/rpc/my_invite_code", (route) => route.fulfill({ json: "ane000000041" }));
  await page.route("**/supabase/rest/v1/follows**", (route) =>
    route.fulfill({
      json: [{ follower: "00000000-0000-4000-8000-000000000041", followee: "00000000-0000-4000-8000-000000000042", created_at: "2026-12-10T10:00:00Z" }],
    }),
  );
  await page.route("**/supabase/rest/v1/cheers**", (route) =>
    route.fulfill({
      json: [{ sender: "00000000-0000-4000-8000-000000000042", recipient: "00000000-0000-4000-8000-000000000041", gesture: "aupa", occasion: "racha:3", created_at: "2026-12-11T10:00:00Z" }],
    }),
  );
  await page.route("**/supabase/rest/v1/duels**", (route) => route.fulfill({ json: [DUEL] }));
  await page.route("**/supabase/rest/v1/duel_answers**", (route) => route.fulfill({ json: [DUEL_ANSWER] }));
  await page.route("**/supabase/rest/v1/streak_pairs**", (route) => route.fulfill({ json: [PAIR] }));
  await page.route("**/supabase/rest/v1/rpc/pair_days", (route) => route.fulfill({ json: [] }));
  // P66: sin suscripción (maybeSingle con GET recibe una lista vacía).
  await page.route("**/supabase/rest/v1/subscriptions**", (route) => route.fulfill({ json: [] }));
  // #133: el bucket avatars de Storage. Una sola foto; la URL firmada sirve sus bytes.
  await page.route("**/supabase/storage/v1/object/sign/avatars/**", async (route) => {
    const req = route.request();
    if (req.method() === "GET") return route.fulfill({ body: state.photo ?? Buffer.alloc(0), contentType: "image/jpeg" });
    if (!state.photo) return route.fulfill({ status: 400, json: { statusCode: "404", error: "not_found", message: "Object not found" } });
    const path = new URL(req.url()).pathname.split("/storage/v1")[1];
    return route.fulfill({ json: { signedURL: `${path}?token=t${++state.signed}` } });
  });
  await page.route("**/supabase/storage/v1/object/avatars/**", async (route) => {
    state.photo = route.request().postDataBuffer();
    state.uploads.push({ path: new URL(route.request().url()).pathname.split("/avatars/")[1], upsert: route.request().headers()["x-upsert"] });
    return route.fulfill({ json: { Key: "avatars/x", Id: "x" } });
  });
  await page.route("**/supabase/storage/v1/object/avatars", async (route) => {
    state.removed.push(...(route.request().postDataJSON().prefixes as string[]));
    state.photo = null;
    return route.fulfill({ json: [] });
  });
  await page.route("**/supabase/rest/v1/rpc/delete_account", async (route) => {
    state.deletedWithPhoto = state.photo !== null;
    state.deleted = true;
    await route.fulfill({ status: 204, body: "" });
  });
  return state;
}
