// Repaso inteligente y práctica personalizada (roadmap P27): lo fallado a propósito vuelve en la pestaña de práctica.
import { expect, test, type Page } from "@playwright/test";
import { buildTiles } from "./l1";
import { skipOnboarding } from "./onboarded";

const shooter = (page: Page) => (name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });

test("tras fallar unas palabras, el repaso inteligente las trae y se pueden practicar", async ({ page }) => {
  const shot = shooter(page);
  await skipOnboarding(page);

  // Sin nada practicado, no hay sesión; una sesión vacía tiene salida.
  await page.goto("/practica/smart");
  await expect(page.getByTestId("practice-empty")).toHaveText("Hoy no tienes nada pendiente de repaso.");
  await page.getByTestId("practice-back").click();
  await expect(page.getByTestId("practice-empty")).toHaveCount(0);
  await page.goto("/practica");
  await expect(page.getByTestId("empty-smart")).toBeVisible();
  await expect(page.getByTestId("empty-personal")).toBeVisible();

  // Falla a propósito la primera frase de la lección 1 y sal.
  await page.goto("/");
  await page.getByTestId("lesson-u_a1_01/l1").click();
  await buildTiles(page, ["ni", "kafe", "bat", "nahi", "dut"]);
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveText("No es correcto");
  await page.getByTestId("continue").click();
  await page.getByTestId("quit").click();

  // La pestaña de práctica ofrece las dos sesiones.
  await page.getByRole("tab", { name: "Práctica" }).click();
  await expect(page.getByTestId("start-smart")).toBeVisible();
  await expect(page.getByTestId("start-personal")).toBeVisible();
  await shot("40-practica");

  // El repaso empieza por la frase fallada; acertarla sale como en una lección.
  await page.getByTestId("start-smart").click();
  await expect(page.getByTestId("bank").locator('[data-testid="tile-ni"]').first()).toBeVisible();
  await buildTiles(page, ["nik", "kafe", "bat", "nahi", "dut"]);
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
  await shot("41-repaso-frase-fallada");
  await page.getByTestId("continue").click();
  await page.getByTestId("quit").click();
  await expect(page.getByTestId("practice-smart")).toBeVisible();

  // La práctica personalizada también se abre, aquí entrando directamente por su dirección.
  await page.goto("/practica/personal");
  await expect(page.getByTestId("quit")).toBeVisible();
  await expect(page.getByTestId("check")).toBeVisible();
  await expect(page.getByTestId("practice-empty")).toHaveCount(0);
});

// Práctica de errores y de gramática (roadmap P28): quien falla el ergativo recibe una sesión de ergativo.
test("tras fallar el ergativo, la práctica de errores lo agrupa y la de gramática ofrece su módulo", async ({ page }) => {
  const shot = shooter(page);
  await skipOnboarding(page);

  await page.goto("/practica");
  await expect(page.getByTestId("empty-errors")).toBeVisible();
  await expect(page.getByTestId("empty-grammar-ergative")).toBeVisible();

  // «Ni kafe bat nahi dut»: falta la -k del ergativo.
  await page.goto("/");
  await page.getByTestId("lesson-u_a1_01/l1").click();
  await buildTiles(page, ["ni", "kafe", "bat", "nahi", "dut"]);
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveText("No es correcto");
  await page.getByTestId("continue").click();
  await page.getByTestId("quit").click();

  // Los fallos salen agrupados por gramática.
  await page.getByRole("tab", { name: "Práctica" }).click();
  await expect(page.getByTestId("mistakes-ergative")).toHaveText(/Ergativo .* · 1 fallo$/);
  await expect(page.getByTestId("start-errors")).toBeVisible();
  // El módulo de ergativo tiene sesión; el de orden de la frase, aún no.
  await expect(page.getByTestId("start-grammar-ergative")).toBeVisible();
  await expect(page.getByTestId("empty-grammar-word_order")).toBeVisible();
  await page.getByTestId("practice-errors").scrollIntoViewIfNeeded();
  await shot("42-practica-errores-gramatica");

  // La sesión de errores es de ergativo: vuelve la frase fallada.
  await page.getByTestId("start-errors").click();
  await expect(page.getByTestId("bank").locator('[data-testid="tile-ni"]').first()).toBeVisible();
  await buildTiles(page, ["nik", "kafe", "bat", "nahi", "dut"]);
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
  await shot("43-sesion-errores-ergativo");
  // Solo se ha visto una frase con ergativo: la sesión es de una pregunta y acaba en el resumen.
  await page.getByTestId("continue").click();
  await expect(page.getByTestId("summary-title")).toHaveText("¡Práctica terminada!");
  await page.getByTestId("finish").click();

  // El módulo de ergativo también la trae.
  await page.getByTestId("start-grammar-ergative").click();
  await expect(page.getByTestId("bank").locator('[data-testid="tile-nik"]').first()).toBeVisible();
  await shot("44-sesion-gramatica-ergativo");
});
