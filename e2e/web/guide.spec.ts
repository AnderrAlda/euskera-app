// Guía de la unidad (roadmap P25): se abre desde la tarjeta de la unidad en el camino y vuelve a él.
import { expect, test } from "@playwright/test";
import { skipOnboarding } from "./onboarded";

test("la guía de la unidad de muestra desde el camino", async ({ page }) => {
  await skipOnboarding(page);
  await page.goto("/");
  await page.getByTestId("guide-u_a1_01").click();

  await expect(page.getByTestId("guide-title")).toHaveText("Guía: Lo de siempre");
  await expect(page.getByTestId("guide-grammar")).toContainText("el verbo suele ir al final");
  await expect(page.getByTestId("guide-grammar")).toContainText("Ergativo");
  await expect(page.getByTestId("guide-sentences")).toContainText("Zurito bat, mesedez.");
  await expect(page.getByTestId("guide-sentences")).toContainText("Un zurito, por favor");
  await expect(page.getByTestId("guide-vocabulary")).toContainText("kafe");
  await expect(page.getByTestId("guide-vocabulary")).toContainText("café");
  await expect(page.getByTestId("guide-notes")).toContainText("El zurito");
  await page.screenshot({ path: `${process.env.OUT}/14-guia-unidad.png`, fullPage: true });

  await page.getByTestId("back").click();
  await expect(page.getByTestId("unit-u_a1_01")).toBeVisible();
});
