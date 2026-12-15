// Perfil local (roadmap P38): con un registro sembrado por la app (prueba de nivel en A2 y una lección perfecta),
// el perfil muestra «Nivel orientativo A2», su puntuación y las primeras insignias.
import { ACHIEVEMENTS } from "@euskera/core";
import { expect, test } from "@playwright/test";
import { PLACEMENT_ITEMS } from "../../apps/mobile/src/onboarding/placementItems";
import { buildTiles, passRest } from "./l1";

const ITEMS = Object.values(PLACEMENT_ITEMS).flat();
const tier = (id: string, i: number) => ACHIEVEMENTS.find((a) => a.id === id)!.tiers[i];

test("el perfil muestra el nivel orientativo A2 y los logros ganados", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("euskera.onboarding.v1", JSON.stringify({ reason: "trabajo", minutes: 10, level: "algo" })),
  );
  // Prueba de nivel: dos «No lo sé» en A2 bajan a A1, y dos aciertos en A1 dejan el resultado en A2.
  await page.goto("/nivel");
  await page.getByTestId("start").click();
  for (let n = 1; n <= 4; n++) {
    await expect(page.getByText(`Pregunta ${n}`, { exact: true })).toBeVisible();
    if (n <= 2) await page.getByTestId("dont-know").click();
    else {
      const ask = await page.getByTestId("placement-ask").textContent();
      const eu = (await page.getByTestId("placement-eu").count()) ? await page.getByTestId("placement-eu").textContent() : null;
      const item = ITEMS.find((i) => i.ask === ask && (i.eu ?? null) === eu)!;
      await page.getByTestId(`option-${item.answer}`).click();
      await page.getByTestId("next").click();
    }
  }
  await expect(page.getByText("Tu nivel: A2")).toBeVisible();
  await page.getByTestId("go").click();
  // Sin unidades de A2 en el paquete, coloca en la última de A1; la lección perfecta es la de la unidad del bar.
  await expect(page).toHaveURL(/\/leccion\/u_a1_05\/l1$/);
  await page.goto("/leccion/u_a1_01/l1");

  // Una lección perfecta.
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
  await expect(page.getByTestId("summary-accuracy")).toHaveText("Precisión: 100 %");
  await page.getByTestId("finish").click();

  await page.goto("/perfil");
  await expect(page.getByTestId("level-cefr")).toHaveText("Nivel orientativo A2");
  await expect(page.getByTestId("level-score")).toHaveText("Puntuación de nivel: 100");
  await expect(page.getByTestId("profile-streak")).toHaveText("Bidea: 1 día");
  await expect(page.getByTestId("achievement-lessons-earned")).toHaveText(`Insignias: ${tier("lessons", 0).name}`);
  await expect(page.getByTestId("achievement-lessons-progress")).toHaveText(`1 / ${tier("lessons", 1).at} para la siguiente`);
  await expect(page.getByTestId("achievement-perfect-earned")).toHaveText(`Insignias: ${tier("perfect", 0).name}`);
  await expect(page.getByTestId("achievement-streak-earned")).toHaveCount(0);
  await expect(page.getByTestId("achievement-streak-progress")).toHaveText(`1 / ${tier("streak", 0).at} para la siguiente`);
  await page.screenshot({ path: `${process.env.OUT}/38-perfil.png`, fullPage: true });
});
