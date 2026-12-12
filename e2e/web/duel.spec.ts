// Duelos (roadmap P52): Ane reta a Jon desde Amigos, Jon acepta y juegan a la vez viendo el avance del otro.
// Dos navegadores con un Supabase simulado compartido. Sin servidor de Realtime, la app relee cada 2 s (respaldo);
// el tiempo real de verdad y quién puede hacer qué lo prueban src/social/duel/duel.live.test.ts y supabase/tests/duels.test.sql.
import { devices, expect, test, type Page, type Route } from "@playwright/test";
import { fakeAuth, fakeProgressServer, signIn } from "./fakeSupabase";
import { skipOnboarding } from "./onboarded";

const ANE = "00000000-0000-4000-8000-000000000041";
const JON = "00000000-0000-4000-8000-000000000042";
const blank = { avatar: null, streak: 0, xp: 0, cefr: null, level_score: null, badges: [] as string[], reason: null };
const profiles: Record<string, Record<string, unknown>> = {
  [ANE]: { ...blank, id: ANE, display_name: "Ane" },
  [JON]: { ...blank, id: JON, display_name: "Jon" },
};
type Q = { prompt: string; options: string[]; answer: number };
type Duel = { id: string; challenger: string; opponent: string; questions: Q[]; status: string; created_at: string };
type Answer = { duel: string; player: string; q: number; choice: number; correct: boolean; ms: number };
type Db = { duels: Duel[]; answers: Answer[] };

const player = (id: string) => ({ id, display_name: profiles[id].display_name, avatar: null });
const withPlayers = (d: Duel) => ({ ...d, challenger_p: player(d.challenger), opponent_p: player(d.opponent) });

async function fakeServer(page: Page, me: string, db: Db) {
  const object = (route: Route) => (route.request().headers()["accept"] ?? "").includes("vnd.pgrst.object");
  const eq = (route: Route, key: string) => new URL(route.request().url()).searchParams.get(key)?.match(/^eq\.(.+)/)?.[1];
  await page.route("**/supabase/rest/v1/profiles**", (route) => {
    if (route.request().method() === "PATCH") return route.fulfill({ status: 204, body: "" });
    const rows = [profiles[eq(route, "id") ?? ""]].filter(Boolean);
    return route.fulfill({ json: object(route) ? (rows[0] ?? null) : rows });
  });
  await page.route("**/supabase/rest/v1/rpc/my_invite_code", (route) => route.fulfill({ json: "codigo000000" }));
  await page.route("**/supabase/rest/v1/follows**", (route) => route.fulfill({ json: me === ANE ? [{ profile: profiles[JON] }] : [] }));
  await page.route("**/supabase/rest/v1/cheers**", (route) => route.fulfill({ json: [] }));
  await page.route("**/supabase/rest/v1/duels**", async (route) => {
    const req = route.request();
    const mine = db.duels.filter((d) => me === d.challenger || me === d.opponent);
    if (req.method() === "POST") {
      const id = `00000000-0000-4000-8000-${String(db.duels.length + 1).padStart(12, "0")}`;
      db.duels.push({ ...req.postDataJSON(), id, challenger: me, status: "pending", created_at: new Date().toISOString() });
      return route.fulfill({ status: 201, json: { id } });
    }
    if (req.method() === "PATCH") {
      const d = mine.find((x) => x.id === eq(route, "id"));
      if (!d || d.opponent !== me || d.status !== "pending") return route.fulfill({ status: 403, json: { code: "42501", message: "denied" } });
      d.status = req.postDataJSON().status;
      return route.fulfill({ status: 204, body: "" });
    }
    const id = eq(route, "id");
    const rows = mine.filter((d) => !id || d.id === id).reverse().map(withPlayers);
    return route.fulfill({ json: object(route) ? (rows[0] ?? null) : rows });
  });
  await page.route("**/supabase/rest/v1/duel_answers**", async (route) => {
    const req = route.request();
    if (req.method() === "POST") {
      const { duel, q, choice, ms } = req.postDataJSON();
      const d = db.duels.find((x) => x.id === duel)!;
      if (db.answers.some((a) => a.duel === duel && a.player === me && a.q === q))
        return route.fulfill({ status: 409, json: { code: "23505", message: "duplicate key" } });
      const correct = d.questions[q].answer === choice;
      db.answers.push({ duel, player: me, q, choice, correct, ms });
      return route.fulfill({ status: 201, json: { correct } });
    }
    return route.fulfill({ json: db.answers.filter((a) => a.duel === eq(route, "duel")).map(({ player: p, q, correct, ms }) => ({ player: p, q, correct, ms })) });
  });
  // Sin servidor de Realtime: el canal se cierra y la app relee de respaldo.
  await page.routeWebSocket(/realtime/, (ws) => ws.close());
}

async function open(page: Page, me: string, db: Db, path: string) {
  await skipOnboarding(page);
  await fakeAuth(page, me);
  await fakeProgressServer().attach(page);
  await fakeServer(page, me, db);
  await signIn(page);
  await page.goto(path);
}

const shot = (page: Page, name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });

/** Responde la pregunta que tenga delante: bien o mal según `right`. */
async function play(page: Page, db: Db, right: boolean) {
  const prompt = await page.getByTestId("duel-prompt").textContent();
  const q = db.duels[0].questions.find((x) => x.prompt === prompt)!;
  const choice = right ? q.answer : (q.answer + 1) % q.options.length;
  const before = await page.getByTestId("duel-me").textContent();
  await page.getByTestId(`duel-option-${choice}`).click();
  // El aviso de la respuesta anterior puede decir lo mismo: se espera a que cuente esta.
  await expect(page.getByTestId("duel-me")).not.toHaveText(before!);
  await expect(page.getByTestId("duel-feedback")).toHaveText(right ? "¡Bien!" : `Era «${q.options[q.answer]}».`);
}

test("Ane reta a Jon, Jon acepta y los dos ven el avance del otro y el mismo resultado", async ({ page: ane, browser, baseURL }) => {
  test.setTimeout(60_000);
  const db: Db = { duels: [], answers: [] };
  await open(ane, ANE, db, "/amigos");
  await ane.getByTestId(`challenge-${JON}`).click();
  await expect(ane.getByTestId("duel-waiting")).toHaveText("Has retado a Jon. En cuanto acepte, empezáis los dos a la vez.");
  expect(db.duels).toMatchObject([{ challenger: ANE, opponent: JON, status: "pending" }]);
  expect(db.duels[0].questions).toHaveLength(5);

  const other = await browser.newContext({ ...devices["iPhone 15"], baseURL });
  const jon = await other.newPage();
  await open(jon, JON, db, "/perfil");
  await jon.getByTestId("open-duels").click();
  await expect(jon.getByTestId(`duel-${db.duels[0].id}`)).toContainText("Ane te reta a un duelo.");
  await jon.getByTestId(`open-duel-${db.duels[0].id}`).click();
  await expect(jon.getByTestId("duel-invite")).toContainText("Ane te reta a un duelo: 5 preguntas rápidas.");
  await shot(jon, "p52-jon-reto");
  await jon.getByTestId("duel-accept").click();
  await expect(jon.getByTestId("duel-prompt")).toBeVisible();

  // Ane, que estaba esperando, empieza sola en cuanto Jon acepta.
  await expect(ane.getByTestId("duel-prompt")).toBeVisible();
  await play(ane, db, true);
  await play(ane, db, true);
  await expect(ane.getByTestId("duel-me")).toHaveText("Tú: 2 aciertos · 2/5");
  // Jon ve el avance de Ane sin tocar nada.
  await expect(jon.getByTestId("duel-them")).toHaveText("Ane: 2/5");
  await play(jon, db, false);
  await expect(ane.getByTestId("duel-them")).toHaveText("Jon: 1/5");
  await shot(jon, "p52-jon-juega");

  for (let i = 0; i < 3; i++) await play(ane, db, true);
  await expect(ane.getByTestId("duel-waiting-rival")).toHaveText("Has terminado. Esperando a que Jon termine…");
  for (let i = 0; i < 4; i++) await play(jon, db, true);

  await expect(jon.getByTestId("duel-result")).toContainText("Ha ganado Ane.");
  await expect(ane.getByTestId("duel-result")).toContainText("¡Has ganado!");
  await expect(ane.getByTestId("duel-final")).toContainText(/^Tú: 5 de 5 en [\d,]+ s · Jon: 4 de 5 en [\d,]+ s$/);
  await expect(jon.getByTestId("duel-final")).toContainText(/^Tú: 4 de 5 en [\d,]+ s · Ane: 5 de 5 en [\d,]+ s$/);
  expect(db.answers).toHaveLength(10);
  await shot(ane, "p52-ane-gana");
  await shot(jon, "p52-jon-resultado");
  await other.close();
});
