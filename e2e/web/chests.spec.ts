// Cofres y bonus (roadmap P36): una lección perfecta desglosa su bonus en el resumen y abre un cofre,
// cuyas monedas llegan al saldo. El cofre de la unidad espera en el camino a que se termine la unidad.
import { RULES, RULES_CHESTS } from "@euskera/core";
import { expect, test } from "@playwright/test";
import { buildTiles, passRest } from "./l1";
import { skipOnboarding } from "./onboarded";

test("una lección perfecta muestra su bonus y abre un cofre", async ({ page }) => {
  const shot = (name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });
  await skipOnboarding(page);
  await page.goto("/");
  await expect(page.getByTestId("chest-u_a1_01-status")).toHaveText("Motxila: termina la unidad para abrirla");
  await page.getByTestId("lesson-u_a1_01/l1").click();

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

  // Sin fallos: bonus de lección perfecta y de combo (10 seguidas), y el total suma el desglose.
  const combo = RULES.COMBO_XP.find((t) => 10 >= t.combo)!.xp;
  await expect(page.getByTestId("summary-accuracy")).toHaveText("Precisión: 100 %");
  await expect(page.getByTestId("reward-base")).toContainText(`+${RULES.LESSON_XP} urrats`);
  await expect(page.getByTestId("reward-perfect")).toContainText(`Bonus de lección perfecta+${RULES.PERFECT_XP} urrats`);
  await expect(page.getByTestId("reward-combo")).toContainText(`Bonus de combo (10 seguidas)+${combo} urrats`);
  await expect(page.getByTestId("reward-boost")).toHaveCount(0);
  await expect(page.getByTestId("summary-xp")).toHaveText(`+${RULES.LESSON_XP + RULES.PERFECT_XP + combo} urrats`);
  await expect(page.getByTestId("reward-coins")).toContainText(`+${RULES.LESSON_COINS + RULES.PERFECT_COINS}`);

  // El cofre: cerrado hasta tocarlo; dentro, un premio de la tabla.
  await expect(page.getByTestId("lesson-chest-coins")).toHaveCount(0);
  await page.getByTestId("open-lesson-chest").click();
  await expect(page.getByTestId("open-lesson-chest")).toHaveCount(0);
  const text = await page.getByTestId("lesson-chest-coins").textContent();
  const chest = Number(/^\+(\d+) txanpon$/.exec(text ?? "")?.[1]);
  expect(RULES_CHESTS.COINS).toContain(chest);
  await shot("36-cofre-leccion-perfecta");

  // Las monedas del cofre ya están en el saldo, y el de la unidad sigue esperando.
  await page.getByTestId("finish").click();
  // «finish» vuelve con router.back(): hay que esperar a que llegue, o ese back() tardío deshace el goto("/tienda").
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId("lesson-u_a1_01/l1-status")).toHaveText("hecha");
  await expect(page.getByTestId("chest-u_a1_01-status")).toHaveText("Motxila: termina la unidad para abrirla");
  await page.goto("/tienda");
  await expect(page.getByTestId("coins")).toHaveText(`${RULES.LESSON_COINS + RULES.PERFECT_COINS + chest} txanpon`);
});
