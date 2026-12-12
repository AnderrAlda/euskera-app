// Privacidad social (roadmap P54): ocultar el perfil y salir de las ligas desde Perfil → Privacidad.
// Quién ve un perfil oculto lo decide el servidor: supabase/tests/privacy.test.sql y social/privacy.live.test.ts.
import { expect, test, type Page } from "@playwright/test";
import { fakeAuth, fakeProfileServer, fakeProgressServer, signIn } from "./fakeSupabase";
import { skipOnboarding } from "./onboarded";

const shot = (page: Page, name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });

test("ocultar el perfil y salir de las ligas", async ({ page }) => {
  await skipOnboarding(page);
  await fakeAuth(page);
  await fakeProgressServer().attach(page);
  const profile = await fakeProfileServer(page);
  await page.route("**/supabase/functions/v1/liga", (route) =>
    route.fulfill({ json: { week: "2026-12-07", tier: 0, joined: false, optedOut: true, standings: [], last: null } }),
  );

  await page.goto("/privacidad");
  await expect(page.getByTestId("friends-signed-out")).toBeVisible();

  await signIn(page);
  await page.goto("/perfil");
  await page.getByTestId("open-privacy").click();
  const hidden = page.getByRole("switch", { name: "Ocultar mi perfil" });
  const leagues = page.getByRole("switch", { name: "Participar en las ligas" });
  await expect(hidden).not.toBeChecked();
  await expect(leagues).toBeChecked();

  await hidden.click();
  await expect(hidden).toBeChecked();
  await expect(page.getByTestId("privacy-hidden-text")).toContainText("Nadie te encuentra");
  await leagues.click();
  await expect(leagues).not.toBeChecked();
  await expect(page.getByTestId("privacy-status")).toHaveText("Guardado.");
  // Solo los cambios de privacidad (la app también publica el resumen del perfil, P48).
  expect(profile.patches.filter((p) => "hidden" in (p as object) || "leagues" in (p as object))).toEqual([{ hidden: true }, { leagues: false }]);
  await shot(page, "privacidad");

  // Al volver a entrar, lo guardado sigue ahí.
  await page.reload();
  await expect(page.getByRole("switch", { name: "Ocultar mi perfil" })).toBeChecked();
  await expect(page.getByRole("switch", { name: "Participar en las ligas" })).not.toBeChecked();

  // La liga lo dice y lleva a volver.
  await page.goto("/liga");
  await expect(page.getByTestId("league-opted-out")).toBeVisible();
  await page.getByTestId("open-privacy").click();
  await expect(page.getByRole("switch", { name: "Participar en las ligas" })).toBeVisible();

  // Si no se puede guardar, lo dice y el interruptor vuelve a como estaba.
  await page.route("**/supabase/rest/v1/profiles**", (route) =>
    route.request().method() === "PATCH" ? route.fulfill({ status: 500, json: {} }) : route.fallback(),
  );
  await page.getByRole("switch", { name: "Ocultar mi perfil" }).click();
  await expect(page.getByTestId("privacy-status")).toHaveText("No se ha podido guardar. Inténtalo de nuevo.");
  await expect(page.getByRole("switch", { name: "Ocultar mi perfil" })).toBeChecked();
});
