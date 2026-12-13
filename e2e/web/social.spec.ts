// Amigos (roadmap P48): A sigue a B desde su enlace de invitación, busca por nombre y muestra su motivo.
// Supabase simulado con page.route; quién ve qué lo prueban supabase/tests/social.test.sql y social.live.test.ts.
import { expect, test, type Page, type Route } from "@playwright/test";
import { fakeAuth, fakeProgressServer, signIn } from "./fakeSupabase";
import { skipOnboarding } from "./onboarded";

const ANE = "00000000-0000-4000-8000-000000000041"; // la cuenta de fakeAuth
const JON = "00000000-0000-4000-8000-000000000042";
const JON_CODE = "j0n000000042";

const blank = { display_name: null, avatar: null, streak: 0, xp: 0, cefr: null, level_score: null, badges: [], reason: null };
const jon = { ...blank, id: JON, display_name: "Jon", avatar: "behia", streak: 6, xp: 340, cefr: "A1", level_score: 160, badges: ["Lehen urratsa", "Txinparta"], reason: "familia" };

async function fakeSocialServer(page: Page) {
  const state = { ane: { ...blank, id: ANE, display_name: "Ane" } as Record<string, unknown>, follows: [] as string[], patches: [] as Record<string, unknown>[] };
  const one = (route: Route, rows: unknown[]) =>
    (route.request().headers()["accept"] ?? "").includes("vnd.pgrst.object") ? route.fulfill({ json: rows[0] ?? null }) : route.fulfill({ json: rows });
  await page.route("**/supabase/rest/v1/profiles**", async (route) => {
    const req = route.request();
    const q = new URL(req.url()).searchParams;
    if (req.method() === "PATCH") {
      expect(q.get("id")).toBe(`eq.${ANE}`);
      state.patches.push(req.postDataJSON());
      Object.assign(state.ane, req.postDataJSON());
      return route.fulfill({ status: 204, body: "" });
    }
    const all = [state.ane, jon];
    const id = q.get("id")?.match(/^eq\.(.+)/)?.[1];
    const name = q.get("display_name")?.replace(/^ilike\.%|%$/g, "").toLowerCase();
    return one(route, all.filter((p) => (!id || p.id === id) && (!name || String(p.display_name).toLowerCase().includes(name)) && (!name || p.id !== ANE)));
  });
  await page.route("**/supabase/rest/v1/rpc/my_invite_code", (route) => route.fulfill({ json: "ane000000041" }));
  await page.route("**/supabase/rest/v1/rpc/profile_by_invite", (route) =>
    route.fulfill({ json: route.request().postDataJSON().code === JON_CODE ? JON : null }),
  );
  await page.route("**/supabase/rest/v1/follows**", async (route) => {
    const req = route.request();
    if (req.method() === "POST") {
      state.follows.push(req.postDataJSON().followee);
      return route.fulfill({ status: 201, body: "" });
    }
    if (req.method() === "DELETE") {
      const id = new URL(req.url()).searchParams.get("followee")?.replace(/^eq\./, "");
      state.follows = state.follows.filter((f) => f !== id);
      return route.fulfill({ status: 204, body: "" });
    }
    return route.fulfill({ json: state.follows.map((f) => ({ profile: f === JON ? jon : null })) });
  });
  return state;
}

const shot = (page: Page, name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });

test("A sigue a B desde su enlace de invitación y lo ve en sus amigos", async ({ page }) => {
  await skipOnboarding(page);
  await fakeAuth(page);
  await fakeProgressServer().attach(page);
  const server = await fakeSocialServer(page);

  // Sin sesión, el enlace pide la cuenta.
  await page.goto(`/amigo?c=${JON_CODE}`);
  await expect(page.getByTestId("friends-signed-out")).toBeVisible();

  await signIn(page);
  await page.goto(`/amigo?c=${JON_CODE}`);
  await expect(page.getByTestId("invite-title")).toHaveText("Jon te invita a aprender juntos.");
  await expect(page.getByTestId("invited-profile-stats")).toHaveText("Bidea: 6 días · Urratsak: 340");
  await expect(page.getByTestId("invited-profile")).toContainText("Nivel orientativo A1 · puntuación 160");
  await expect(page.getByTestId("invited-profile")).toContainText("Aprende euskera por: Familia");
  await page.getByTestId(`follow-${JON}`).click();
  await expect(page.getByTestId(`follow-${JON}`)).toHaveText("Dejar de seguir");
  expect(server.follows).toEqual([JON]);
  await shot(page, "p48-sigue-desde-enlace");

  await page.getByTestId("open-friends").click();
  await expect(page.getByTestId(`friend-${JON}-stats`)).toHaveText("Bidea: 6 días · Urratsak: 340");
  await expect(page.getByTestId("invite-link")).toHaveText(/\/amigo\?c=ane000000041$/);
  // Publica su propio resumen y muestra su motivo si quiere.
  await expect.poll(() => server.patches.some((p) => "xp" in p && "badges" in p)).toBe(true);
  await page.getByTestId("show-reason").click();
  await expect(page.getByTestId("hide-reason")).toBeVisible();
  await expect(page.getByTestId("my-profile")).toContainText("Aprende euskera por: Vivir en Euskal Herria");
  expect(server.patches.at(-1)).toEqual({ reason: "vivir" });
  await shot(page, "p48-amigos");

  // Buscar por nombre y dejar de seguir.
  await page.getByTestId("search-input").fill("jo");
  await page.getByTestId("search").click();
  await expect(page.getByTestId(`result-${JON}`)).toBeVisible();
  await page.getByTestId(`result-${JON}`).getByTestId(`follow-${JON}`).click();
  await expect(page.getByTestId(`friend-${JON}`)).toHaveCount(0);
  expect(server.follows).toEqual([]);
  await page.getByTestId("search-input").fill("zz");
  await page.getByTestId("search").click();
  await expect(page.getByTestId("search-empty")).toBeVisible();
});

test("un enlace que no existe lo dice", async ({ page }) => {
  await skipOnboarding(page);
  await fakeAuth(page);
  await fakeProgressServer().attach(page);
  await fakeSocialServer(page);
  await signIn(page);
  await page.goto("/amigo?c=nada");
  await expect(page.getByTestId("invite-missing")).toBeVisible();
});
