// Cuenta con código por correo (roadmap P41): quien ya hizo la primera lección crea la cuenta y conserva su XP.
// Supabase Auth se simula con page.route (verify-web.sh exporta con EXPO_PUBLIC_SUPABASE_URL=<origen>/supabase);
// la prueba en vivo contra Supabase local y su buzón está descrita en el PR de P41.
import { expect, test, type Page } from "@playwright/test";
import { buildTiles, passRest } from "./l1";
import { skipOnboarding } from "./onboarded";

const EMAIL = "ane@example.eus";
const CODE = "123456";

async function fakeAuth(page: Page) {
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
        user: { id: "00000000-0000-4000-8000-000000000041", aud: "authenticated", email, app_metadata: {}, user_metadata: {}, created_at: "2026-12-10T00:00:00Z" },
      },
    });
  });
  // El cierre de sesión local avisa al servidor; no hace falta para la prueba.
  await page.route("**/supabase/auth/v1/logout**", (route) => route.fulfill({ status: 204 }));
  return sent;
}

test("hace la primera lección, crea la cuenta con el código del correo y conserva su XP", async ({ page }) => {
  const shot = (name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });
  const sent = await fakeAuth(page);
  await skipOnboarding(page);

  // Primera lección, sin cuenta.
  await page.goto("/leccion/u_a1_01/l1");
  await buildTiles(page, ["nik", "kafe", "bat", "nahi", "dut"]);
  await page.getByTestId("check").click();
  await page.getByTestId("continue").click();
  await page.getByTestId("answer-input").fill("Hoy voy al monte");
  await page.getByTestId("check").click();
  await page.getByTestId("continue").click();
  await page.getByTestId("option-0").click();
  await page.getByTestId("check").click();
  await page.getByTestId("continue").click();
  await passRest(page);
  await page.getByTestId("continue").click();
  await page.getByTestId("finish").click();

  await page.goto("/perfil");
  const xp = (await page.getByTestId("profile-xp").textContent())!;
  expect(xp).toMatch(/^XP: [1-9]\d*$/);
  await expect(page.getByTestId("account-status")).toHaveText(/Crea una cuenta/);
  await page.getByTestId("account-card").scrollIntoViewIfNeeded();
  await shot("41-perfil-sin-cuenta");
  await page.getByTestId("open-account").click();

  // Correo → código.
  await expect(page).toHaveURL(/\/cuenta$/);
  await expect(page.getByTestId("send-code")).toHaveAttribute("aria-disabled", "true");
  await page.getByTestId("email-input").fill("  Ane@Example.eus ");
  await page.getByTestId("send-code").click();
  await expect(page.getByTestId("code-sent")).toContainText(EMAIL);
  expect(sent).toEqual([EMAIL]);
  await shot("42-cuenta-codigo");

  // Un código incorrecto da un error propio en castellano.
  await page.getByTestId("code-input").fill("654321");
  await page.getByTestId("verify").click();
  await expect(page.getByTestId("account-error")).toHaveText("El código no es correcto o ha caducado. Revísalo o pide otro.");

  // El bueno abre la sesión y el progreso sigue ahí.
  await page.getByTestId("code-input").fill(CODE);
  await page.getByTestId("verify").click();
  await expect(page.getByTestId("signed-in")).toHaveText(`Has entrado como ${EMAIL}`);
  await expect(page.getByTestId("account-progress")).toContainText(`${xp.slice(4)} XP`);
  await shot("43-cuenta-dentro");

  // La sesión se conserva al reiniciar, y el perfil mantiene el XP.
  await page.goto("/perfil");
  await expect(page.getByTestId("account-status")).toHaveText(`Has entrado como ${EMAIL}`);
  await expect(page.getByTestId("profile-xp")).toHaveText(xp);

  // Cerrar sesión no borra el progreso del dispositivo.
  await page.getByTestId("open-account").click();
  await page.getByTestId("sign-out").click();
  await expect(page.getByTestId("email-input")).toBeVisible();
  await page.goto("/perfil");
  await expect(page.getByTestId("profile-xp")).toHaveText(xp);
  await expect(page.getByTestId("account-status")).toHaveText(/Crea una cuenta/);
});
