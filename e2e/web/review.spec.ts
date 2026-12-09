// Explicación del error, errata, otra forma correcta, revisión agrupada y reportar un problema (roadmap P19).
import { expect, test, type Page } from "@playwright/test";
import { buildTiles, passRest } from "./l1";
import { skipOnboarding } from "./onboarded";

const shooter = (page: Page) => (name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });

test("un error previsto, una errata y un reporte; la revisión agrupa los fallos por etiqueta", async ({ page }) => {
  const shot = shooter(page);
  await skipOnboarding(page);
  await page.goto("/");
  await page.getByTestId("lesson-u_a1_01/l1").click();

  // 1. El ergativo omitido: un fallo con su explicación en castellano.
  await buildTiles(page, ["ni", "kafe", "bat", "nahi", "dut"]);
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveText("No es correcto");
  await expect(page.getByTestId("why")).toHaveText("Con 'nahi dut' hay alguien que quiere algo, así que el sujeto lleva -k (ergativo): nik, no ni.");
  await shot("21-fallo-ergativo");

  // Reportar el ejercicio: el formulario se abre, se envía y el ejercicio queda marcado como reportado.
  await page.getByTestId("report").click();
  await expect(page.getByTestId("report-send")).toBeDisabled();
  await page.getByTestId("report-input").fill("Creo que «ni» también debería valer");
  await shot("22-reportar");
  await page.getByTestId("report-send").click();
  await expect(page.getByTestId("reported")).toBeVisible();
  await expect(page.getByTestId("report")).toHaveCount(0);
  await page.getByTestId("continue").click();

  // 2. Una errata se acepta y se señala.
  await page.getByTestId("answer-input").fill("Hoy voy al monet");
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveText("Bien, con una errata");
  await expect(page.getByTestId("typo")).toHaveText("Se escribe monte");
  await expect(page.getByTestId("lives")).toHaveText("♥ 4");
  await shot("23-errata");
  // Un ejercicio sin reportar ofrece el botón.
  await expect(page.getByTestId("report")).toBeVisible();
  await page.getByTestId("continue").click();

  // 3-8. Aciertos hasta el final.
  await page.getByTestId("option-0").click();
  await page.getByTestId("check").click();
  await page.getByTestId("continue").click();
  await passRest(page);
  await page.getByTestId("continue").click();

  // Resumen: la revisión agrupa el fallo bajo su etiqueta gramatical, con la respuesta y la explicación.
  await expect(page.getByTestId("review")).toBeVisible();
  await expect(page.getByTestId("review-ergative")).toContainText("Ergativo (-k): quien hace la acción");
  await expect(page.getByTestId("review-ergative")).toContainText("Nik kafe bat nahi dut.");
  await expect(page.getByTestId("review-ergative")).toContainText("nik, no ni");
  await expect(page.getByTestId("review-otros")).toHaveCount(0);
  await shot("24-revision-agrupada");

  // El reporte quedó en el registro: tras recargar, el mismo ejercicio sigue marcado como reportado.
  await page.reload();
  await page.goto("/leccion/u_a1_01/l1");
  await expect(page.getByTestId("prompt")).toHaveText("Yo quiero un café");
  await expect(page.getByTestId("reported")).toBeVisible();
});

test("una respuesta correcta distinta de la principal muestra la otra forma", async ({ page }) => {
  await skipOnboarding(page);
  await page.goto("/");
  await page.getByTestId("lesson-u_a1_01/l1").click();
  await buildTiles(page, ["kafe", "bat", "nahi", "dut"]);
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
  await expect(page.getByTestId("other")).toHaveText("Otra forma correcta: Nik kafe bat nahi dut.");
  await shooter(page)("25-otra-forma");
});
