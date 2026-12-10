// El camino (roadmap P14): el paquete A1 incluido, sus secciones y lo desbloqueado sin progreso.
import { expect, test } from "@playwright/test";
import { skipOnboarding } from "./onboarded";

test("el camino abre la primera lección de la unidad de muestra y bloquea el resto", async ({ page }) => {
  await skipOnboarding(page);
  await page.goto("/");
  for (const cefr of ["A1", "A2", "B1", "B2"]) await expect(page.getByTestId(`section-${cefr}`)).toBeVisible();
  await expect(page.getByTestId("pack-error")).toHaveCount(0);
  const unit = page.getByTestId("unit-u_a1_01");
  await expect(unit).toContainText("Lo de siempre");
  await expect(page.getByTestId("lesson-u_a1_01/l1-status")).toHaveText("abierta");
  // El salto (P24) se puede intentar desde el principio; lo demás espera a la lección 1.
  await expect(page.getByTestId("lesson-u_a1_01/l_jump-status")).toHaveText("abierta");
  for (const l of ["l_mastery", "l_check", "l_review"]) {
    await expect(page.getByTestId(`lesson-u_a1_01/${l}-status`)).toHaveText("bloqueada");
  }
  await expect(page.getByTestId("section-A2")).toContainText("Sus unidades llegan más adelante.");
  await page.screenshot({ path: `${process.env.OUT}/06-camino.png`, fullPage: true });
});
