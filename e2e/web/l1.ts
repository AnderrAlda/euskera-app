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

/** Acierta tocando la primera opción y comprobando. */
export async function pickFirst(page: Page) {
  await page.getByTestId("option-0").click();
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
}

/** Los dos de escucha (P18): escribir lo que se oye y elegir lo que se oye, con aciertos; acaba tras el segundo «Continuar». */
export async function passListening(page: Page, shot?: (name: string) => Promise<unknown>) {
  await expect(page.getByText("Escribe lo que oyes")).toBeVisible();
  // La frase no se lee antes de responder.
  await expect(page.getByTestId("prompt")).toHaveCount(0);
  await expect(page.getByText("Zurito bat, mesedez.")).toHaveCount(0);
  await page.getByTestId("listen").click(); // la repite
  await page.getByTestId("answer-input").fill("Zurito bat, mesedez.");
  await shot?.("p18-escuchar-escribir");
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
  await expect(page.getByTestId("prompt")).toHaveText("Zurito bat, mesedez.");
  await page.getByTestId("continue").click();
  await expect(page.getByText("Elige lo que oyes")).toBeVisible();
  await page.getByTestId("option-0").click();
  await shot?.("p18-escuchar-elegir");
  await pickFirst(page);
  await page.getByTestId("continue").click();
}

/** Ejercicios 4 a 10 (elegir la imagen, emparejar, completar el hueco, completar el diálogo, los dos de escucha y leer y responder) con aciertos;
 * el último «Continuar» queda por pulsar. `shot` guarda capturas de los ejercicios de P17. */
export async function passRest(page: Page, shot?: (name: string) => Promise<unknown>, speaking?: () => Promise<unknown>) {
  await expect(page.getByText("Elige la imagen")).toBeVisible();
  await expect(page.getByTestId("prompt")).toHaveText("kafe");
  // Cada opción enseña su ilustración propia del paquete (P70), dibujada como SVG.
  for (const [i, img] of ["img_kafe", "img_ogi", "img_etxe"].entries())
    await expect(page.getByTestId(`option-${i}`).getByTestId(`illustration-${img}`).locator("svg path").first()).toBeVisible();
  await page.getByTestId("option-0").click();
  await shot?.("19-elegir-imagen");
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
  await page.getByTestId("continue").click();
  await matchAll(page, ["etxe", "mendi", "kafe", "ogi"]);
  await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
  await page.getByTestId("continue").click();
  await pickFirst(page);
  await page.getByTestId("continue").click();
  await pickFirst(page);
  await page.getByTestId("continue").click();
  await passListening(page, shot);
  await speaking?.(); // los de habla (P32) solo aparecen con reconocedor
  await expect(page.getByTestId("reading")).toContainText("ITXITA. Astelehenetan atsedena.");
  await expect(page.getByTestId("prompt")).toHaveText("¿Cuándo cierra este bar?");
  await page.getByTestId("option-0").click();
  await shot?.("20-leer-responder");
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
}

/** La l1 entera, desde la lección abierta hasta pulsar «Terminar». */
export async function passFirstLesson(page: Page) {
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
  await page.getByTestId("finish").click();
}
