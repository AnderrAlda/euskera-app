// Prueba de nivel (roadmap P22): quien dice saber algo la hace completa al terminar el onboarding. Quien lo acierta
// todo sale con B2 y quien no sabe nada, con A1; el resultado queda en el registro y lleva a la primera lección de
// su unidad (P23). Que el primero acabe más adelante en el camino lo prueba core (placement.test.ts): el paquete de hoy solo tiene una unidad de A1.
import { expect, test, type Page } from "@playwright/test";
import { PLACEMENT_ITEMS } from "../../apps/mobile/src/onboarding/placementItems";

const ITEMS = Object.values(PLACEMENT_ITEMS).flat();

async function startTest(page: Page) {
  await page.addInitScript(() =>
    localStorage.setItem("euskera.onboarding.v1", JSON.stringify({ reason: "trabajo", minutes: 10, level: "algo" })),
  );
  await page.goto("/nivel");
  await expect(page.getByTestId("placement-intro")).toBeVisible();
  await page.getByTestId("start").click();
}

/** Responde hasta el resultado: bien (eligiendo la opción correcta) o con «No lo sé». Devuelve cuántas preguntas hubo. */
async function answerAll(page: Page, right: boolean) {
  let n = 0;
  const question = page.getByTestId("placement-question");
  for (;;) {
    await expect(question.or(page.getByTestId("placement-result"))).toBeVisible();
    if (!(await question.isVisible())) break;
    n++;
    await expect(page.getByText(`Pregunta ${n}`, { exact: true })).toBeVisible();
    if (right) {
      const ask = await page.getByTestId("placement-ask").textContent();
      const eu = (await page.getByTestId("placement-eu").count()) ? await page.getByTestId("placement-eu").textContent() : null;
      const item = ITEMS.find((i) => i.ask === ask && (i.eu ?? null) === eu);
      expect(item, `pregunta desconocida: ${ask} ${eu}`).toBeDefined();
      await page.getByTestId(`option-${item!.answer}`).click();
      await expect(page.getByTestId(`option-${item!.answer}`)).toHaveAttribute("aria-checked", "true");
      if (n === 1) await page.screenshot({ path: `${process.env.OUT}/14-nivel-pregunta.png`, fullPage: true });
      await page.getByTestId("next").click();
    } else {
      await page.getByTestId("dont-know").click();
    }
    await expect(page.getByText(`Pregunta ${n}`, { exact: true })).toHaveCount(0);
  }
  return n;
}

test("quien lo acierta todo sube hasta B2 y empieza en la unidad donde le coloca", async ({ page }) => {
  await startTest(page);
  expect(await answerAll(page, true)).toBe(6); // A2, B1 y B2: dos aciertos en cada uno
  await expect(page.getByText("Tu nivel: B2")).toBeVisible();
  await expect(page.getByTestId("placement-later")).toContainText("Las unidades de B2 llegan más adelante");
  await page.screenshot({ path: `${process.env.OUT}/15-nivel-b2.png`, fullPage: true });
  await page.getByTestId("go").click();
  // Sin unidades de B2 en el paquete, coloca en la última que hay (de momento, la de la cuadrilla).
  await expect(page).toHaveURL(/\/leccion\/u_a1_05\/l1$/);
});

test("quien no sabe ninguna baja hasta A1 y empieza por la primera lección", async ({ page }) => {
  await startTest(page);
  expect(await answerAll(page, false)).toBe(4); // A2 y A1: dos fallos en cada uno
  await expect(page.getByText("Tu nivel: A1")).toBeVisible();
  await expect(page.getByTestId("placement-later")).toHaveCount(0);
  await page.screenshot({ path: `${process.env.OUT}/16-nivel-a1.png`, fullPage: true });
  await page.getByTestId("go").click();
  await expect(page.getByTestId("prompt")).toHaveText("Yo quiero un café");
  await page.getByTestId("quit").click();
  await expect(page.getByTestId("lesson-u_a1_01/l1-status")).toHaveText("abierta");
});

test("quien no quiere la prueba empieza desde el principio", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("euskera.onboarding.v1", JSON.stringify({ reason: "trabajo", minutes: 10, level: "algo" })),
  );
  await page.goto("/nivel");
  await page.getByTestId("skip").click();
  await expect(page.getByTestId("prompt")).toHaveText("Yo quiero un café");
  await page.getByTestId("quit").click();
  await expect(page.getByTestId("lesson-u_a1_01/l1-status")).toHaveText("abierta");
});
