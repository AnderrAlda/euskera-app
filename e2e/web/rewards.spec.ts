// Vidas, moneda y tienda (roadmap P35): perder la última vida en una lección y recuperarla en la tienda sin salir.
// El saldo sale de `derive`: cada lección de /proba da RULES.LESSON_COINS y la recarga cuesta RULES.PRICES.lives_refill.
import { RULES } from "@euskera/core";
import { expect, test, type Page } from "@playwright/test";
import { buildTiles, matchAll } from "./l1";
import { skipOnboarding } from "./onboarded";

const shooter = (page: Page) => (name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });

async function expectWrong(page: Page, lives: number) {
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveText("No es correcto");
  await expect(page.getByTestId("lives")).toHaveText(`♥ ${lives}`);
}

/** Cinco fallos en la lección 1: el último deja sin vidas. */
async function loseAllLives(page: Page) {
  await page.goto("/");
  await page.getByTestId("lesson-u_a1_01/l1").click();
  await buildTiles(page, ["ni", "kafe", "bat", "nahi", "dut"]);
  await expectWrong(page, 4);
  await page.getByTestId("continue").click();
  await page.getByTestId("answer-input").fill("Mañana como pan");
  await expectWrong(page, 3);
  await page.getByTestId("continue").click();
  await page.getByTestId("option-1").click();
  await expectWrong(page, 2);
  await page.getByTestId("continue").click();
  await page.getByTestId("option-1").click();
  await expectWrong(page, 1);
  await page.getByTestId("continue").click();
  await matchAll(page, ["etxe", "mendi", "kafe", "ogi"]);
  await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
  await page.getByTestId("continue").click();
  await page.getByTestId("option-1").click();
  await expectWrong(page, 0);
  await page.getByTestId("continue").click();
}

/** Responde lo que salga (un intento por pregunta, acierte o no) hasta el resumen de la sesión. */
async function answerUntilSummary(page: Page) {
  for (let i = 0; i < 20 && !(await page.getByTestId("summary-title").isVisible()); i++) {
    const pairs = page.locator('[data-testid^="pair-eu-"]');
    if (await page.getByTestId("answer-input").isVisible()) await page.getByTestId("answer-input").fill("ez dakit");
    else if (await page.getByTestId("bank").isVisible()) await page.getByTestId("bank").locator('[data-testid^="tile-"]').first().click();
    else if (await page.getByTestId("option-0").isVisible()) await page.getByTestId("option-0").click();
    else if (await pairs.count()) {
      const ids = await pairs.evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")!.slice("pair-eu-".length)));
      await matchAll(page, ids);
    }
    if (await page.getByTestId("check").isVisible()) await page.getByTestId("check").click();
    await expect(page.getByTestId("verdict")).toBeVisible();
    await page.getByTestId("continue").click();
    // La pregunta respondida sigue en pantalla (bloqueada) hasta que se va el veredicto.
    await expect(page.getByTestId("verdict")).toBeHidden();
  }
  await expect(page.getByTestId("summary-title")).toHaveText("¡Práctica terminada!");
}

test("sin vidas a mitad de lección, se recargan en la tienda y la lección sigue", async ({ page }) => {
  const shot = shooter(page);
  await skipOnboarding(page);

  // Monedas para dos recargas (para que un doble toque se notara): lecciones de /proba, una por acierto.
  const coins = 2 * RULES.PRICES.lives_refill;
  const lessons = coins / RULES.LESSON_COINS;
  await page.goto("/proba");
  await page.getByTestId("option-Kaixo").click();
  for (let i = 1; i <= lessons; i++) {
    await page.getByTestId("check").click();
    await expect(page.getByTestId("progress")).toContainText(`Urratsak: ${i * 10}`);
  }

  // La tienda: saldo derivado, recarga bloqueada con las vidas llenas.
  await page.goto("/tienda");
  await expect(page.getByTestId("coins")).toHaveText(`${coins} txanpon`);
  await expect(page.getByTestId("blocked-lives_refill")).toHaveText("Ya tienes todas las Arnasak.");
  await expect(page.getByTestId("buy-lives_refill")).toBeDisabled();
  await expect(page.getByTestId("blocked-xp_boost")).toHaveCount(0);
  await expect(page.getByTestId("buy-xp_boost")).toBeEnabled();
  await shot("24-tienda");

  await loseAllLives(page);

  // Sin vidas: la lección ofrece la tienda o salir; seguir está bloqueado hasta recargar.
  await expect(page.getByTestId("out-of-lives")).toHaveText("Te has quedado sin Arnasak");
  await expect(page.getByTestId("resume")).toBeDisabled();
  await expect(page.getByTestId("quit")).toBeEnabled();
  await shot("25-sin-vidas");
  await page.getByTestId("buy-lives_refill").dblclick();
  await expect(page.getByTestId("bought")).toHaveText("Comprado: Recargar Arnasak.");
  await expect(page.getByTestId("shop-lives")).toHaveText(`♥ ${RULES.MAX_LIVES}`);
  // Un doble toque es una sola compra: el saldo baja una vez, aunque alcanzaba para dos.
  await expect(page.getByTestId("coins")).toHaveText(`${coins - RULES.PRICES.lives_refill} txanpon`);
  await expect(page.getByTestId("out-of-lives")).toHaveText("Ya tienes Arnasak");
  await expect(page.getByTestId("resume")).toBeEnabled();
  await shot("26-vidas-recargadas");

  // La lección sigue en el ejercicio siguiente con las vidas llenas.
  await page.getByTestId("resume").click();
  await expect(page.getByTestId("lives")).toHaveText(`♥ ${RULES.MAX_LIVES}`);
  await page.getByTestId("option-0").click();
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
});

// Las vidas se recuperan con práctica (#126): la práctica se hace sin vidas, sus fallos no cuestan y al terminarla vuelve una.
test("sin vidas, una práctica terminada devuelve una vida y la lección sigue", async ({ page }) => {
  const shot = shooter(page);
  await skipOnboarding(page);
  await loseAllLives(page);

  await expect(page.getByTestId("out-of-lives")).toHaveText("Te has quedado sin Arnasak");
  await shot("27-sin-vidas-practica");
  await page.getByTestId("practice-for-life").click();

  // Con 0 vidas la práctica se abre y se puede responder; fallar no deja sin vidas a mitad.
  await expect(page.getByTestId("lives")).toHaveText("♥ 0");
  await answerUntilSummary(page);
  await expect(page.getByTestId("summary-life")).toHaveText("♥ +1 arnas: la práctica te devuelve el aliento");
  await shot("28-practica-devuelve-vida");
  await page.getByTestId("finish").click();

  // De vuelta en la lección, con una vida para seguir.
  await expect(page.getByTestId("out-of-lives")).toHaveText("Ya tienes Arnasak");
  await page.getByTestId("resume").click();
  await expect(page.getByTestId("lives")).toHaveText("♥ 1");
});
