// Registro de progreso en SQLite (roadmap P13): sobrevive a recargar la página y aguanta 10 000 eventos.
import { expect, test } from "@playwright/test";

test("el XP y la racha sobreviven a recargar la app", async ({ page }) => {
  const shot = (name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png` });
  await page.goto("/proba");
  await expect(page.getByTestId("progress")).toHaveText("Urratsak: 0 · Bidea: 0 días");
  await page.getByTestId("option-Kaixo").click();
  await page.getByTestId("check").click();
  await expect(page.getByTestId("progress")).toHaveText("Urratsak: 10 · Bidea: 1 día");
  await page.reload();
  await expect(page.getByTestId("progress")).toHaveText("Urratsak: 10 · Bidea: 1 día");
  await shot("04-progreso-tras-recargar");
});

test("lee y deriva 10 000 eventos en menos de 100 ms", async ({ page }) => {
  await page.goto("/medir");
  const medida = page.getByTestId("medida");
  await expect(medida).toContainText("10000 eventos, 100000 XP.", { timeout: 60_000 });
  await page.screenshot({ path: `${process.env.OUT}/05-medida.png` });
  const texto = (await medida.textContent()) ?? "";
  console.log(`medida: ${texto}`);
  const readDeriveMs = Number(/Leer y derivar: (\d+) ms/.exec(texto)?.[1]);
  expect(readDeriveMs).toBeLessThan(100);
});
