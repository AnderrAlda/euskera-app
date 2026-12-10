// Primera lección antes del registro (roadmap P23): desde una instalación limpia, de la bienvenida al resumen de la
// primera lección (pedir en el bar) sin pedir ningún dato. El progreso queda en el camino, sin cuenta.
import { expect, test } from "@playwright/test";
import { buildTiles, passRest } from "./l1";

test("de la bienvenida al resumen de la primera lección sin pedir ningún dato", async ({ page }) => {
  const shot = (name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });
  // Ningún campo de correo, contraseña ni nombre en ninguna pantalla del recorrido.
  const noPersonalData = () =>
    expect(page.locator('input[type="email"], input[type="password"], input[autocomplete]')).toHaveCount(0);
  await page.goto("/");
  await expect(page.getByTestId("onboarding-welcome")).toBeVisible();
  await noPersonalData();
  await page.getByTestId("next").click();
  for (const o of ["trabajo", "5", "cero", "cafe"]) {
    await noPersonalData();
    await page.getByTestId(`option-${o}`).click();
    await page.getByTestId("next").click();
  }

  // Sin camino ni formulario de cuenta: directo a la primera lección, la del bar.
  await expect(page).toHaveURL(/\/leccion\/u_a1_01\/l1$/);
  await expect(page.getByTestId("prompt")).toHaveText("Yo quiero un café");
  await noPersonalData();
  await shot("21-primera-leccion");
  await buildTiles(page, ["nik", "kafe", "bat", "nahi", "dut"]);
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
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
  await shot("22-primera-leccion-resumen");
  await noPersonalData();

  await page.getByTestId("finish").click();
  await expect(page.getByTestId("lesson-u_a1_01/l1-status")).toHaveText("hecha");
  // Se conserva al reiniciar: el registro local de eventos es el progreso que subirá la cuenta (P47).
  await page.reload();
  await expect(page.getByTestId("lesson-u_a1_01/l1-status")).toHaveText("hecha");
  await shot("23-primera-leccion-camino");
});
