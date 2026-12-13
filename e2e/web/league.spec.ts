// Liga semanal (roadmap P49): la clasificación del grupo con el usuario en su puesto.
// La función edge `liga` se simula con page.route; el cálculo lo prueban packages/core (leagues.test.ts),
// supabase/tests/leagues.test.sql y apps/mobile/src/social/league.live.test.ts.
import { expect, test, type Page } from "@playwright/test";
import { fakeAuth, fakeProfileServer, fakeProgressServer, signIn } from "./fakeSupabase";
import { skipOnboarding } from "./onboarded";

const ANE = "00000000-0000-4000-8000-000000000041"; // la cuenta de fakeAuth

function monday(d = new Date()) {
  const day = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}
const week = monday();
const lastWeek = monday(new Date(Date.parse(week) - 86_400_000));

const names = ["Itziar", "Mikel", "Josune", "Ane", "Unai", "Leire", "Gorka", "Nerea", "Iker", "Amaia", "Peio", "Maite"];
const standings = names.map((name, i) => ({
  id: name === "Ane" ? ANE : `00000000-0000-4000-8000-0000000001${String(i).padStart(2, "0")}`,
  name,
  avatar: i % 3 === 0 ? "behia" : null,
  xp: 300 - i * 20,
  rank: i + 1,
  zone: i < 7 ? "up" : i >= names.length - 5 ? "down" : "stay",
  me: name === "Ane",
}));

async function fakeLeague(page: Page) {
  const state = { calls: 0, joined: false, fail: false };
  await page.route("**/supabase/functions/v1/liga", (route) => {
    state.calls++;
    expect(route.request().headers()["authorization"]).toMatch(/^Bearer /);
    if (state.fail) return route.fulfill({ status: 500, json: { error: "No se ha podido cargar la liga" } });
    return route.fulfill({
      json: state.joined
        ? { week, tier: 1, joined: true, standings, last: { week: lastWeek, tier: 0, rank: 2, next: 1 } }
        : { week, tier: 0, joined: false, standings: [], last: null },
    });
  });
  return state;
}

const shot = (page: Page, name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });

test("la liga de la semana con el usuario en su puesto", async ({ page }) => {
  await skipOnboarding(page);
  await fakeAuth(page);
  await fakeProgressServer().attach(page);
  await fakeProfileServer(page);
  const league = await fakeLeague(page);

  await page.goto("/liga");
  await expect(page.getByTestId("friends-signed-out")).toBeVisible();
  expect(league.calls).toBe(0);

  await signIn(page);
  // Aún sin lecciones esta semana: no está en ningún grupo.
  await page.goto("/perfil");
  await page.getByTestId("open-league").click();
  await expect(page.getByTestId("league-name")).toHaveText("Gailurra Jaizkibel");
  await expect(page.getByTestId("league-not-joined")).toBeVisible();

  // Con un error se puede reintentar.
  league.joined = true;
  league.fail = true;
  await page.reload();
  await expect(page.getByTestId("league-error")).toBeVisible();
  league.fail = false;
  await page.getByTestId("league-retry").click();

  await expect(page.getByTestId("league-name")).toHaveText("Gailurra Larrun");
  await expect(page.getByTestId("league-last")).toHaveText("La semana pasada quedaste 2.º en Gailurra Jaizkibel y subes a Gailurra Larrun.");
  await expect(page.getByText(/^Quedan \d días?\./)).toBeVisible();
  const me = page.getByTestId("league-me");
  await expect(me).toContainText("Tú");
  await expect(me).toContainText("240 urrats");
  await expect(me.getByLabel("Puesto 4, tú, 240 urrats, zona de ascenso")).toBeVisible();
  await expect(page.getByTestId("league-row-12").getByLabel("Puesto 12, Maite, 80 urrats, zona de descenso")).toBeVisible();
  await expect(page.getByTestId("league-row-1")).toContainText("Itziar");
  await me.scrollIntoViewIfNeeded();
  await shot(page, "p49-liga");
});
