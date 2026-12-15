// Lista de palabras y tarjetas de repaso (roadmap P29): tras dos lecciones, la lista enseña lo aprendido ordenado por
// fuerza y una ronda de tarjetas lo repasa; lo fallado en la ronda pasa de abajo a encabezar la lista.
import { expect, test, type Page } from "@playwright/test";
import { passFirstLesson } from "./l1";
import { skipOnboarding } from "./onboarded";

const shooter = (page: Page) => (name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });

test("tras dos lecciones, la lista ordena las palabras por fuerza y una ronda de tarjetas las repasa", async ({ page }) => {
  const shot = shooter(page);
  await skipOnboarding(page);

  // Sin lecciones no hay palabras ni tarjetas, y la ronda vacía tiene salida.
  await page.goto("/practica");
  await expect(page.getByTestId("empty-words")).toBeVisible();
  await expect(page.getByTestId("empty-cards")).toBeVisible();
  await page.goto("/tarjetas");
  await expect(page.getByTestId("cards-empty")).toBeVisible();
  await page.getByTestId("cards-back").click();

  // Dos lecciones: la l1 y la de maestría de la primera unidad.
  await page.goto("/");
  await page.getByTestId("lesson-u_a1_01/l1").click();
  await passFirstLesson(page);
  await page.getByTestId("lesson-u_a1_01/l_mastery").click();
  await page.getByTestId("answer-input").fill("Ostiraletan koadrilarekin afaltzen dut.");
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
  await page.getByTestId("continue").click();
  await page.getByTestId("finish").click();
  await expect(page.getByTestId("lesson-u_a1_01/l_mastery-status")).toHaveText("hecha");

  // La lista: cada palabra con sus formas más usadas, su fuerza y su audio de contexto.
  await page.getByRole("tab", { name: "Práctica" }).click();
  await expect(page.getByTestId("open-words")).toHaveText(/^Ver lista · \d+ palabras$/);
  await page.getByTestId("open-words").click();
  await expect(page.getByTestId("word-kafe")).toBeVisible();
  await expect(page.getByTestId("word-etxe")).toBeVisible();
  await expect(page.getByTestId("forms-etxe")).toContainText("etxean");
  await expect(page.getByRole("progressbar", { name: /^Fuerza de kafe: \d+ %$/ })).toBeVisible();
  await expect(page.getByTestId("listen-kafe")).toBeVisible();
  await page.getByTestId("listen-kafe").click();
  await shot("p29-lista-palabras");
  await page.getByTestId("words-back").click();

  // La ronda: se aciertan todas menos la última, que se falla a propósito (la correcta va en el sitio i % 3).
  await page.getByTestId("start-cards").click();
  await expect(page.getByTestId("review-card")).toBeVisible();
  const total = Number((await page.getByTestId("cards-count").textContent())!.match(/de (\d+)/)![1]);
  expect(total).toBeGreaterThanOrEqual(3);
  const first = (await page.getByTestId("card-word").textContent())!;
  await shot("p29-tarjeta");
  let failed = "";
  for (let i = 0; i < total; i++) {
    await expect(page.getByTestId("cards-count")).toHaveText(`Tarjeta ${i + 1} de ${total}`);
    const last = i === total - 1;
    if (last) failed = (await page.getByTestId("card-word").textContent())!;
    await page.getByTestId(`card-option-${last ? (i + 1) % 3 : i % 3}`).click();
    await expect(page.getByTestId("card-verdict")).toHaveText(last ? /^Era «.+»$/ : "¡Bien!");
    if (last) await shot("p29-tarjeta-fallada");
    await page.getByTestId("card-next").click();
  }
  expect(failed).not.toBe(first);
  await expect(page.getByTestId("cards-done")).toHaveText("¡Ronda terminada!");
  await expect(page.getByTestId("cards-score")).toHaveText(`${total - 1} de ${total} bien`);
  await page.getByTestId("cards-back").click();

  // Lo fallado en la ronda es ahora lo más débil: encabeza la lista con fuerza 0.
  await page.getByTestId("open-words").click();
  await expect(page.getByTestId("word-list").locator('[data-testid^="word-"]').first()).toHaveAttribute("data-testid", `word-${failed}`);
  await expect(page.getByRole("progressbar", { name: `Fuerza de ${failed}: 0 %` })).toBeVisible();
  await shot("p29-lista-tras-tarjetas");
});
