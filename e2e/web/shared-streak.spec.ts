// Racha compartida (roadmap P51): Ane invita a Jon, Jon acepta y la racha de los dos sube cuando los dos practican el
// mismo día. Dos navegadores con un Supabase simulado compartido; quién puede invitar, aceptar y ver los días lo prueban
// supabase/tests/streak_pairs.test.sql y src/social/pair/pair.live.test.ts.
import { devices, expect, test, type Page, type Route } from "@playwright/test";
import { fakeAuth, fakeProgressServer, signIn } from "./fakeSupabase";
import { skipOnboarding } from "./onboarded";

const ANE = "00000000-0000-4000-8000-000000000041";
const JON = "00000000-0000-4000-8000-000000000042";
const blank = { avatar: null, streak: 0, xp: 0, cefr: null, level_score: null, badges: [] as string[], reason: null };
const profiles: Record<string, Record<string, unknown>> = {
  [ANE]: { ...blank, id: ANE, display_name: "Ane" },
  [JON]: { ...blank, id: JON, display_name: "Jon", streak: 2 },
};
const player = (id: string) => ({ id, display_name: profiles[id].display_name, avatar: null });
const day = (offset: number) => {
  const d = new Date(Date.now() + offset * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
type Pair = { id: string; inviter: string; partner: string; status: string; started_at: string | null };
type State = { pairs: Pair[]; days: { user_id: string; day: string }[] };

async function fakeServer(page: Page, me: string, state: State) {
  const one = (route: Route, rows: unknown[]) =>
    (route.request().headers()["accept"] ?? "").includes("vnd.pgrst.object") ? route.fulfill({ json: rows[0] ?? null }) : route.fulfill({ json: rows });
  const eq = (route: Route, key: string) => new URL(route.request().url()).searchParams.get(key)?.match(/^eq\.(.+)/)?.[1];
  await page.route("**/supabase/rest/v1/profiles**", (route) =>
    route.request().method() === "PATCH" ? route.fulfill({ status: 204, body: "" }) : one(route, [profiles[eq(route, "id") ?? ""]].filter(Boolean)),
  );
  await page.route("**/supabase/rest/v1/rpc/my_invite_code", (route) => route.fulfill({ json: "codigo000000" }));
  // Ane sigue a Jon; Jon no sigue a nadie.
  await page.route("**/supabase/rest/v1/follows**", (route) => route.fulfill({ json: me === ANE ? [{ profile: profiles[JON] }] : [] }));
  const mine = () => state.pairs.filter((p) => p.inviter === me || p.partner === me);
  await page.route("**/supabase/rest/v1/streak_pairs**", async (route) => {
    const req = route.request();
    if (req.method() === "POST") {
      state.pairs.push({ id: "pareja-1", inviter: me, partner: req.postDataJSON().partner, status: "pending", started_at: null });
      return route.fulfill({ status: 201, body: "" });
    }
    const pair = state.pairs.find((p) => p.id === eq(route, "id"));
    if (req.method() === "PATCH") {
      // Como si hubiera aceptado hace tres días: así cuentan ayer y anteayer.
      Object.assign(pair!, { status: "active", started_at: new Date(Date.now() - 3 * 86_400_000).toISOString() });
      return route.fulfill({ status: 204, body: "" });
    }
    if (req.method() === "DELETE") {
      state.pairs.splice(state.pairs.indexOf(pair!), 1);
      return route.fulfill({ status: 204, body: "" });
    }
    return route.fulfill({ json: mine().map((p) => ({ ...p, inviter_p: player(p.inviter), partner_p: player(p.partner) })) });
  });
  await page.route("**/supabase/rest/v1/rpc/pair_days", (route) => route.fulfill({ json: state.days }));
}

async function open(page: Page, me: string, state: State) {
  await skipOnboarding(page);
  await fakeAuth(page, me);
  await fakeProgressServer().attach(page);
  await fakeServer(page, me, state);
  await signIn(page);
  await page.goto("/amigos");
}

const shot = (page: Page, name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });

test("Ane invita a Jon, Jon acepta y la racha compartida sube cuando los dos practican el mismo día", async ({ page, browser, baseURL }) => {
  // Anteayer y ayer practicaron los dos; hoy, de momento, solo Jon.
  const state: State = {
    pairs: [],
    days: [
      { user_id: ANE, day: day(-2) }, { user_id: JON, day: day(-2) },
      { user_id: ANE, day: day(-1) }, { user_id: JON, day: day(-1) },
      { user_id: JON, day: day(0) },
    ],
  };
  await open(page, ANE, state);
  await page.getByTestId(`pair-invite-${JON}`).click();
  await expect(page.getByTestId(`pair-${JON}`)).toContainText("Esperando a que Jon acepte tu invitación.");
  await expect(page.getByTestId(`pair-invite-${JON}`)).toHaveCount(0);

  const other = await browser.newContext({ ...devices["iPhone 15"], baseURL });
  const jon = await other.newPage();
  await open(jon, JON, state);
  await expect(jon.getByTestId(`pair-${ANE}`)).toContainText("Ane te invita a una Bidea compartida.");
  await shot(jon, "p51-jon-invitado");
  await jon.getByTestId(`pair-accept-${ANE}`).click();
  await expect(jon.getByTestId(`pair-streak-${ANE}`)).toHaveText("Bidea compartida: 2 días");
  await other.close();

  await page.reload();
  await expect(page.getByTestId(`pair-streak-${JON}`)).toHaveText("Bidea compartida: 2 días");
  await expect(page.getByTestId(`pair-today-${JON}`)).toHaveText("Hoy: te falta practicar · Jon ya ha practicado");
  await shot(page, "p51-ane-antes");

  // Ane practica hoy (su lección llega al servidor): la racha de los dos sube.
  state.days.push({ user_id: ANE, day: day(0) });
  await page.reload();
  await expect(page.getByTestId(`pair-streak-${JON}`)).toHaveText("Bidea compartida: 3 días");
  await expect(page.getByTestId(`pair-today-${JON}`)).toHaveText("Hoy: tú ya has practicado · Jon ya ha practicado");
  await expect(page.getByTestId(`pair-week-${JON}`)).toContainText("de 10 días entre los dos");
  await shot(page, "p51-racha-sube");

  // Y cualquiera de los dos la termina.
  await page.getByTestId(`pair-end-${JON}`).click();
  await expect(page.getByTestId(`pair-${JON}`)).toHaveCount(0);
  await expect(page.getByTestId(`pair-invite-${JON}`)).toBeVisible();
});
