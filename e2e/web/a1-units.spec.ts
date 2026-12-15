// A1, primera mitad (roadmap P71): las unidades del camino y la primera lección de cada una, jugable.
import { expect, test, type Page } from "@playwright/test";
import { buildTiles } from "./l1";
import { skipOnboarding } from "./onboarded";

const UNITS = [
  { id: "u_a1_01", title: "Lo de siempre" },
  { id: "u_a1_02", title: "Y tú, ¿quién eres?" },
  { id: "u_a1_03", title: "¿Cuánto es?" },
  { id: "u_a1_04", title: "Ya casi estamos" },
  { id: "u_a1_05", title: "¿Quién trae el pan?" },
];

test("el camino de A1 enseña sus cinco unidades en orden", async ({ page }) => {
  await skipOnboarding(page);
  await page.goto("/");
  const section = page.getByTestId("section-A1");
  for (const u of UNITS) await expect(section.getByTestId(`unit-${u.id}`)).toContainText(u.title);
  const order = await section.locator('[data-testid^="unit-u_a1_"]').evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")));
  expect(order).toEqual(UNITS.map((u) => `unit-${u.id}`));
  // Sin progreso, lo obligatorio de las unidades nuevas espera; el salto se puede intentar.
  await expect(page.getByTestId("lesson-u_a1_02/l1-status")).toHaveText("bloqueada");
  await expect(page.getByTestId("lesson-u_a1_05/l_jump-status")).toHaveText("abierta");
  await page.screenshot({ path: `${process.env.OUT}/a1-camino.png`, fullPage: true });
});

/** Acierta el primer ejercicio de la lección abierta y comprueba que pasa al segundo. */
async function firstRight(page: Page, unit: string, answer: () => Promise<void>) {
  await answer();
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
  await page.screenshot({ path: `${process.env.OUT}/a1-${unit}-l1.png`, fullPage: true });
  await page.getByTestId("continue").click();
  await expect(page.getByTestId("verdict")).toHaveCount(0);
  await expect(page.getByTestId("prompt")).toBeVisible();
}

const FIRST: Record<string, { prompt: RegExp; answer: (page: Page) => Promise<void> }> = {
  u_a1_02: { prompt: /soy mikel/i, answer: (p) => buildTiles(p, ["kaixo", "ni", "Mikel", "naiz"]) },
  u_a1_03: { prompt: /quiero un kilo de manzanas/i, answer: (p) => buildTiles(p, ["sagar", "kilo", "bat", "nahi", "dut"]) },
  u_a1_04: { prompt: /vamos al monte/i, answer: (p) => buildTiles(p, ["bihar", "mendira", "goaz"]) },
  u_a1_05: { prompt: /^Gaur afaria txokoan\?$/, answer: (p) => p.getByTestId("answer-input").fill("¿Hoy cena en el txoko?") },
};

for (const [unit, { prompt, answer }] of Object.entries(FIRST)) {
  test(`la primera lección de ${unit} se abre y se juega`, async ({ page }) => {
    await skipOnboarding(page);
    await page.goto(`/leccion/${unit}/l1`);
    await expect(page.getByTestId("prompt")).toHaveText(prompt);
    await firstRight(page, unit, () => answer(page));
  });
}
