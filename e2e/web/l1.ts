// Pasos de la lección 1 de la unidad de muestra que comparten varios recorridos.
import { expect, type Page } from "@playwright/test";

/** Construye la respuesta tocando fichas del banco, en orden. */
export async function buildTiles(page: Page, words: string[]) {
  for (const w of words) await page.getByTestId("bank").locator(`[data-testid="tile-${w}"][aria-pressed="false"]`).first().click();
}

/** Empareja cada palabra en euskera con su significado. */
export async function matchAll(page: Page, ids: string[]) {
  for (const id of ids) {
    await page.getByTestId(`pair-eu-${id}`).click();
    await page.getByTestId(`pair-es-${id}`).click();
  }
}

/** Ejercicios 4 a 6 (emparejar, completar el hueco y completar el diálogo) con aciertos; el último «Continuar» queda por pulsar. */
export async function passMatchBlankDialogue(page: Page) {
  await matchAll(page, ["etxe", "mendi", "kafe", "ogi"]);
  await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
  await page.getByTestId("continue").click();
  await page.getByTestId("option-0").click();
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
  await page.getByTestId("continue").click();
  await page.getByTestId("option-0").click();
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
}
