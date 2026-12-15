// Historias (roadmap P55): la historia de muestra de principio a fin, con una pregunta fallada que explica el fallo
// y otra acertada. Las líneas salen una a una con su personaje; el resumen cuenta las preguntas acertadas.
import { expect, test, type Page } from "@playwright/test";
import { skipOnboarding } from "./onboarded";

const shooter = (page: Page) => (name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });

test("la historia de muestra se lee entera, con una respuesta fallada y otra acertada", async ({ page }) => {
  const shot = shooter(page);
  await skipOnboarding(page);

  // La pestaña de práctica tiene las historias; sin historias de B1 o B2, no hay estante de avanzadas.
  await page.goto("/practica");
  await expect(page.getByRole("heading", { name: "Historias", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Historias avanzadas" })).toHaveCount(0);
  await page.getByTestId("open-story-st_txokoa").click();

  // Las líneas salen una a una, con quién habla.
  const line0 = page.getByTestId("story-line-0");
  await expect(line0).toContainText("Maddi");
  await expect(line0).toContainText("Kaixo, Mikel! Zer ekarri duzu?");
  await expect(page.getByTestId("story-line-1")).toHaveCount(0);
  for (const i of [1, 2, 3]) {
    await page.getByTestId("story-next").click();
    await expect(page.getByTestId(`story-line-${i}`)).toBeVisible();
  }
  await expect(page.getByTestId("story-line-2")).toContainText("Nik ere ogia ekarri dut.");

  // Primera pregunta: se falla. No se puede seguir sin responder; el fallo da la respuesta y el porqué.
  await page.getByTestId("story-next").click();
  const ask1 = page.getByTestId("story-ask-4");
  await expect(ask1.getByTestId("dialogue")).toBeVisible();
  await expect(page.getByTestId("story-next")).toHaveCount(0);
  await ask1.getByTestId("option-1").click();
  await ask1.getByTestId("check").click();
  await expect(ask1.getByTestId("verdict")).toHaveText("No es correcto");
  await expect(ask1.getByTestId("best")).toHaveText("Ogia ekarri dut.");
  await expect(ask1.getByTestId("why")).toContainText("ha traído pan");
  await shot("historia-fallo");

  // El final: dos líneas más y la segunda pregunta, acertada.
  for (const i of [5, 6]) {
    await page.getByTestId("story-next").click();
    await expect(page.getByTestId(`story-line-${i}`)).toBeVisible();
  }
  await page.getByTestId("story-next").click();
  const ask2 = page.getByTestId("story-ask-7");
  await ask2.getByTestId("option-0").click();
  await ask2.getByTestId("check").click();
  await expect(ask2.getByTestId("verdict")).toHaveText("¡Bien!");
  await expect(page.getByTestId("story-next")).toHaveText("Terminar");
  await page.getByTestId("story-next").click();

  await expect(page.getByTestId("story-done")).toBeVisible();
  await expect(page.getByTestId("story-score")).toHaveText("1 de 2 preguntas bien");
  await shot("historia-fin");
  await page.getByTestId("story-back").click();
  await expect(page.getByTestId("open-story-st_txokoa")).toBeVisible();
});

test("una historia que no existe tiene salida", async ({ page }) => {
  await skipOnboarding(page);
  await page.goto("/historia?h=no_existe");
  await expect(page.getByTestId("story-missing")).toBeVisible();
});
