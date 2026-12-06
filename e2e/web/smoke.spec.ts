// Mismo recorrido que e2e/smoke.yaml, sobre la exportación web. Es la verificación de las máquinas sin simulador de iOS.
import { expect, test } from "@playwright/test";

test("elegir y comprobar una respuesta", async ({ page }, info) => {
  const shot = (name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png` });
  await page.goto("/");
  await expect(page.getByText("Nola esaten da «hola» euskaraz?")).toBeVisible();
  await shot("01-inicio");
  await page.getByTestId("option-Agur").click();
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveText("Ez. Erantzun zuzena: Kaixo");
  await shot("02-incorrecta");
  await page.getByTestId("option-Kaixo").click();
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveText("Zuzena!");
  await shot("03-correcta");
});
