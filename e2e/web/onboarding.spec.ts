// Onboarding (roadmap P21 y P61): un usuario nuevo recorre bienvenida, motivo, meta, nivel y recordatorio y entra en su primera
// lección (P23; si dijo que ya sabe algo, tras rechazar la prueba de nivel de P22). Al salir de ella, el camino.
// Tras recargar (el equivalente web de reiniciar la app) va directo al camino.
import { expect, test } from "@playwright/test";

test("un usuario nuevo recorre las cinco pantallas, entra en la primera lección y no las repite", async ({ page }) => {
  const shot = (name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });
  await page.goto("/");

  await expect(page.getByTestId("onboarding-welcome")).toBeVisible();
  await expect(page.getByTestId("mascota")).toBeVisible();
  await shot("09-onboarding-bienvenida");
  await page.getByTestId("next").click();

  await expect(page.getByTestId("onboarding-reason")).toBeVisible();
  for (const r of ["trabajo", "familia", "vivir", "identidad"]) await expect(page.getByTestId(`option-${r}`)).toBeVisible();
  await expect(page.getByTestId("next")).toHaveAttribute("aria-disabled", "true");
  await page.getByTestId("option-familia").click();
  await expect(page.getByTestId("option-familia")).toHaveAttribute("aria-checked", "true");
  await shot("10-onboarding-motivo");
  await page.getByTestId("next").click();

  await expect(page.getByTestId("onboarding-minutes")).toBeVisible();
  for (const m of ["5", "10", "15"]) await expect(page.getByTestId(`option-${m}`)).toBeVisible();
  await expect(page.getByTestId("next")).toHaveAttribute("aria-disabled", "true");
  await page.getByTestId("option-10").click();
  // Atrás conserva lo elegido.
  await page.getByTestId("back").click();
  await expect(page.getByTestId("option-familia")).toHaveAttribute("aria-checked", "true");
  await page.getByTestId("next").click();
  await expect(page.getByTestId("option-10")).toHaveAttribute("aria-checked", "true");
  await shot("11-onboarding-meta");
  await page.getByTestId("next").click();

  await expect(page.getByTestId("onboarding-level")).toBeVisible();
  for (const l of ["Empiezo de cero", "Sé algo", "Lo aprendí y lo he olvidado"]) await expect(page.getByText(l)).toBeVisible();
  await expect(page.getByTestId("next")).toHaveAttribute("aria-disabled", "true");
  await page.getByTestId("option-olvidado").click();
  await shot("12-onboarding-nivel");
  await page.getByTestId("next").click();

  // Recordatorio (P61): se explica antes de pedir permiso y sugiere horas de adulto.
  await expect(page.getByTestId("onboarding-reminder")).toBeVisible();
  await expect(page.getByText(/Un solo aviso al día/)).toBeVisible();
  for (const t of ["Con el café", "En el transporte", "Después de cenar"]) await expect(page.getByText(t)).toBeVisible();
  await expect(page.getByTestId("next")).toHaveAttribute("aria-disabled", "true");
  await page.getByTestId("option-transporte").click();
  await expect(page.getByTestId("option-transporte")).toHaveAttribute("aria-checked", "true");
  await shot("12b-onboarding-recordatorio");
  await page.getByTestId("next").click();

  // Dijo que lo aprendió y lo ha olvidado: se le ofrece la prueba de nivel (P22, placement.spec.ts). No la hace.
  await expect(page.getByTestId("placement-intro")).toBeVisible();
  await page.getByTestId("skip").click();

  await expect(page.getByTestId("prompt")).toHaveText("Yo quiero un café");
  await page.getByTestId("quit").click();
  await expect(page.getByTestId("section-A1")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("euskera.onboarding.v1"))).toBe(
    JSON.stringify({ reason: "familia", minutes: 10, level: "olvidado" }),
  );
  expect(await page.evaluate(() => localStorage.getItem("euskera.reminder.v1"))).toBe(
    JSON.stringify({ hour: 18, minute: 30 }),
  );

  await page.reload();
  await expect(page.getByTestId("section-A1")).toBeVisible();
  await expect(page.getByTestId("onboarding-welcome")).toHaveCount(0);
  await shot("13-onboarding-tras-reiniciar");
});

test("«Ahora no» termina el onboarding sin recordatorio", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("next").click();
  for (const o of ["vivir", "5", "cero"]) {
    await page.getByTestId(`option-${o}`).click();
    await page.getByTestId("next").click();
  }
  await expect(page.getByTestId("onboarding-reminder")).toBeVisible();
  await page.getByTestId("skip").click();
  await expect(page.getByTestId("prompt")).toHaveText("Yo quiero un café");
  await page.getByTestId("quit").click();
  await expect(page.getByTestId("section-A1")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("euskera.reminder.v1"))).toBeNull();
});
