// Preparación de examen (roadmap P59): el simulacro A1 completo, parte a parte, hasta el resultado orientativo.
// Sin reconocedor de voz, la expresión oral queda sin practicar y el resultado lo dice.
import { expect, test, type Page } from "@playwright/test";
import { skipOnboarding } from "./onboarded";

const shooter = (page: Page) => (name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });

// Las opciones van barajadas en el simulacro: se eligen por su texto.
async function choose(page: Page, text: string) {
  await page.locator('[data-testid^="option-"]').filter({ hasText: new RegExp(`^${text}$`) }).click();
  await page.getByTestId("check").click();
}

async function write(page: Page, text: string) {
  await page.getByTestId("answer-input").fill(text);
  await page.getByTestId("check").click();
}

test("un simulacro A1 completo da un resultado orientativo por partes, sin presentarse como certificado", async ({ page }) => {
  const shot = shooter(page);
  await skipOnboarding(page);

  await page.goto("/practica");
  await expect(page.getByRole("heading", { name: "Preparación de examen" })).toBeVisible();
  await expect(page.getByTestId("exam-ex_a1_1")).toContainText("A1 · 5 partes");
  await expect(page.getByText("no es un examen oficial")).toBeVisible();
  await page.getByTestId("open-exam-ex_a1_1").click();

  // La portada dice qué es y qué no, y las partes en el orden de la prueba.
  await expect(page.getByTestId("exam-disclaimer")).toContainText("no es un examen oficial");
  for (const part of ["reading", "listening", "structures", "writing", "speaking"]) await expect(page.getByTestId(`exam-part-${part}`)).toBeVisible();
  await page.getByTestId("exam-start").click();

  const step = async (n: number, section: string, act: () => Promise<void>, verdict = "¡Bien!") => {
    await expect(page.getByTestId("exam-section")).toHaveText(section);
    await expect(page.getByTestId("exam-progress")).toHaveText(`Pregunta ${n} de 8`);
    await act();
    await expect(page.getByTestId("verdict")).toHaveText(verdict);
    await page.getByTestId("exam-next").click();
  };
  await step(1, "Comprensión lectora · Irakurmena", () => choose(page, "El sábado al mediodía"));
  await step(2, "Comprensión lectora · Irakurmena", () => choose(page, "Ir al monte"));
  await step(3, "Comprensión oral · Entzumena", () => choose(page, "Zortzietan han nago."));
  await step(4, "Comprensión oral · Entzumena", () => choose(page, "Gailurrera ordubete falta da."));
  // Un fallo en estructuras: da la respuesta y el porqué, sin cortar el simulacro.
  await expect(page.getByTestId("exam-progress")).toHaveText("Pregunta 5 de 8");
  await choose(page, "Errenteriara");
  await expect(page.getByTestId("verdict")).toHaveText("No es correcto");
  await expect(page.getByTestId("why")).toContainText("-ra es adónde vas");
  await shot("examen-fallo");
  await page.getByTestId("exam-next").click();
  await step(6, "Estructuras y vocabulario · Egiturak", () => choose(page, "Bi euro dira."));
  await step(7, "Expresión escrita · Idazmena", () => write(page, "Kafe bat nahi dut"));
  await expect(page.getByTestId("exam-next")).toHaveCount(0);
  await write(page, "Nekatuta nago");
  await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
  await expect(page.getByTestId("exam-next")).toHaveText("Ver el resultado");
  await page.getByTestId("exam-next").click();

  // El resultado: por partes, la oral sin practicar, y el aviso de que no certifica.
  await expect(page.getByTestId("exam-done")).toHaveText("Resultado orientativo");
  await expect(page.getByTestId("exam-score")).toHaveText("7 de 8 bien");
  await expect(page.getByTestId("exam-result-structures")).toHaveText("Estructuras y vocabulario: 1 de 2");
  await expect(page.getByTestId("exam-skipped-speaking")).toHaveText("Expresión oral: sin practicar");
  await expect(page.getByTestId("exam-band-close")).toBeVisible();
  await expect(page.getByText("no certifica ningún perfil").last()).toBeVisible();
  await shot("examen-resultado");
  await page.getByTestId("exam-back").click();
  await expect(page.getByTestId("open-exam-ex_a1_1")).toBeVisible();
});

test("un simulacro que no existe tiene salida", async ({ page }) => {
  await skipOnboarding(page);
  await page.goto("/examen?e=no_existe");
  await expect(page.getByTestId("exam-missing")).toBeVisible();
});
