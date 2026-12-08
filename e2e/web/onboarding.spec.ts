// Onboarding (roadmap P21): un usuario nuevo recorre bienvenida, motivo, meta y nivel y llega al camino.
// Tras recargar (el equivalente web de reiniciar la app) va directo al camino.
import { expect, test } from "@playwright/test";

test("un usuario nuevo recorre las cuatro pantallas, llega al camino y no las repite", async ({ page }) => {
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

  await expect(page.getByTestId("section-A1")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("euskera.onboarding.v1"))).toBe(
    JSON.stringify({ reason: "familia", minutes: 10, level: "olvidado" }),
  );

  await page.reload();
  await expect(page.getByTestId("section-A1")).toBeVisible();
  await expect(page.getByTestId("onboarding-welcome")).toHaveCount(0);
  await shot("13-onboarding-tras-reiniciar");
});
