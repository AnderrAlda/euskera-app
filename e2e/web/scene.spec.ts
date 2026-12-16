// Mundo explorable (roadmap P58): la escena del mercado completa. Se habla con Maddi, Karim y Mikel, escribiendo; cada
// charla cumple un objetivo de la misión y, con los tres, la misión queda cumplida. Una charla por la rama que no
// toca (Mikel: «no puedo») no cumple su objetivo.
import { expect, test, type Page } from "@playwright/test";
import { skipOnboarding } from "./onboarded";

const shooter = (page: Page) => (name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });

const write = async (page: Page, text: string) => {
  await page.getByTestId("talk-input").fill(text);
  await page.getByTestId("talk-send").click();
};

const goal = (page: Page, i: number) => page.getByTestId(`scene-goal-${i}`);

test("la escena del mercado: tres personajes y la misión cumplida", async ({ page }) => {
  const shot = shooter(page);
  await skipOnboarding(page);
  await page.goto("/practica");
  await expect(page.getByRole("heading", { name: "Lugares", exact: true })).toBeVisible();
  await page.getByTestId("open-scene-sc_azoka").click();
  await expect(page.getByRole("heading", { name: "El mercado del sábado" })).toBeVisible();
  for (const i of [0, 1, 2]) await expect(goal(page, i)).toContainText("○");
  await expect(page.getByTestId("scene-done")).toHaveCount(0);
  await shot("escena-inicio");

  // Maddi: una respuesta que no encaja (aviso) y luego la compra.
  await page.getByTestId("scene-talk-h_fruta").click();
  await expect(page.getByTestId("talk-turn-0")).toContainText("Kaixo! Zer nahi duzu?");
  await write(page, "Nik kafe bat nahi dut");
  await expect(page.getByTestId("talk-feedback-1")).toContainText("Maddi vende fruta");
  await write(page, "sagar kilo bat nahi dut");
  await expect(page.getByTestId("talk-turn-3")).toContainText("Beste ezer?");
  await write(page, "ez, eskerrik asko");
  await expect(page.getByTestId("talk-turn-5")).toContainText("Bi euro dira.");
  await expect(page.getByTestId("talk-done")).toBeVisible();
  await page.getByTestId("talk-back").click();
  await expect(goal(page, 0)).toContainText("✓");
  await expect(goal(page, 1)).toContainText("○");

  // Mikel por la rama del «no»: la charla termina, pero su objetivo sigue pendiente.
  await page.getByTestId("scene-talk-h_mikel").click();
  await write(page, "gaur ezin dut, lana daukat");
  await expect(page.getByTestId("talk-turn-2")).toContainText("Lasai, beste egun batean.");
  await page.getByTestId("talk-quit").click();
  await expect(goal(page, 2)).toContainText("○");

  // Karim: el pan.
  await page.getByTestId("scene-talk-h_ogia").click();
  await expect(page.getByTestId("talk-turn-0")).toContainText("Egun on! Ogia nahi duzu?");
  await write(page, "ogi bat nahi dut");
  await expect(page.getByTestId("talk-done")).toBeVisible();
  await page.getByTestId("talk-back").click();
  await expect(goal(page, 1)).toContainText("✓");
  await expect(page.getByTestId("scene-done")).toHaveCount(0);

  // Mikel otra vez, ahora por el «sí»: basta con llegar a su pregunta para cumplir el último objetivo.
  await page.getByTestId("scene-talk-h_mikel").click();
  await write(page, "zortzietan han nago");
  await expect(page.getByTestId("talk-turn-2")).toContainText("Zer ekarriko duzu?");
  await page.getByTestId("talk-quit").click();
  for (const i of [0, 1, 2]) await expect(goal(page, i)).toContainText("✓");
  await expect(page.getByTestId("scene-done")).toHaveText("¡Misión cumplida!");
  await shot("escena-mision-cumplida");
});

test("una escena que no existe avisa y deja volver", async ({ page }) => {
  await skipOnboarding(page);
  await page.goto("/escena?s=nada");
  await expect(page.getByTestId("scene-missing")).toBeVisible();
});
