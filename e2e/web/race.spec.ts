// Práctica de escucha y reto contrarreloj (roadmap P30): las dos sesiones se abren desde la pestaña de práctica.
import { expect, test, type Page } from "@playwright/test";
import { passFirstLesson } from "./l1";
import { skipOnboarding } from "./onboarded";

const shooter = (page: Page) => (name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });
const LISTENING = /^(Escribe lo que oyes|Elige lo que oyes)$/;

test("tras una lección, la práctica de escucha trae solo audio y la Lasterketa empareja contra el reloj", async ({ page }) => {
  const shot = shooter(page);
  await skipOnboarding(page);

  // Sin lecciones, ninguna de las dos tiene contenido.
  await page.goto("/practica");
  await expect(page.getByTestId("empty-listening")).toBeVisible();
  await expect(page.getByTestId("empty-race")).toBeVisible();
  await page.goto("/lasterketa");
  await expect(page.getByTestId("race-empty")).toBeVisible();

  await page.goto("/");
  await page.getByTestId("lesson-u_a1_01/l1").click();
  await passFirstLesson(page);
  // Antes de recargar, la lección tiene que haber vuelto al camino ya guardada.
  await expect(page.getByTestId("lesson-u_a1_01/l1-status")).toHaveText("hecha");

  // Sin recargar (como words.spec): el reloj falso del navegador corre solo, pero deja adelantar el minuto del reto.
  await page.clock.install();
  await page.getByRole("tab", { name: "Práctica" }).click();

  // Práctica de escucha: cada pregunta es de audio (escribir o elegir lo que se oye).
  await expect(page.getByTestId("start-listening")).toHaveText(/^Empezar · \d+ preguntas$/);
  const n = Number((await page.getByTestId("start-listening").textContent())!.match(/(\d+)/)![1]);
  expect(n).toBeGreaterThanOrEqual(2);
  await page.getByTestId("practice-listening").screenshot({ path: `${process.env.OUT}/p30-practica-escucha.png` });
  await page.getByTestId("practice-race").screenshot({ path: `${process.env.OUT}/p30-practica-lasterketa.png` });
  await page.getByTestId("start-listening").click();
  for (let i = 0; i < n; i++) {
    const heading = page.getByText(LISTENING);
    await expect(heading).toBeVisible();
    // Solo se sabe la frase de la l1; las demás se responden mal, que en práctica no cuesta nada.
    if ((await heading.textContent()) === "Escribe lo que oyes") {
      if (i === 0) await shot("p30-escucha");
      await page.getByTestId("answer-input").fill("Zurito bat, mesedez.");
    } else await page.getByTestId("option-0").click();
    await page.getByTestId("check").click();
    await expect(page.getByTestId("verdict")).toBeVisible();
    await page.getByTestId("continue").click();
  }
  await expect(page.getByText(LISTENING)).toHaveCount(0);

  // Lasterketa: un tablero entero acertado trae otro; un fallo quita dos segundos.
  await page.getByTestId("finish").click();
  await page.getByRole("tab", { name: "Práctica" }).click();
  await expect(page.getByTestId("practice-race")).toContainText("Lasterketa");
  await page.getByTestId("start-race").click();
  await expect(page.getByTestId("race-clock")).toHaveText(/^(1:00|0:59|0:58)$/);
  const ids = async () =>
    (await page.locator('[data-testid^="race-eu-"]').evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")!))).map((t) => t.slice("race-eu-".length));
  const board = await ids();
  expect(board.length).toBeGreaterThanOrEqual(3);
  for (const [n, id] of board.entries()) {
    await page.getByTestId(`race-eu-${id}`).click();
    if (n === 0) await shot("p30-lasterketa");
    await page.getByTestId(`race-es-${id}`).click();
  }
  await expect(page.getByTestId("race-count")).toHaveText(`${board.length} parejas`);
  const [a, b] = await ids();
  await page.getByTestId(`race-eu-${a}`).click();
  await page.getByTestId(`race-es-${b}`).click();
  await expect(page.getByTestId("race-status")).toContainText("no son pareja");
  const left = Number((await page.getByTestId("race-clock").textContent())!.split(":")[1]);
  expect(left).toBeLessThanOrEqual(58);

  // Se acaba el minuto.
  await page.clock.runFor(60_000);
  await expect(page.getByTestId("race-done")).toHaveText("¡Tiempo!");
  await expect(page.getByTestId("race-score")).toHaveText(`${board.length} parejas en un minuto`);
  await expect(page.getByTestId("race-mistakes")).toHaveText("1 fallo");
  await shot("p30-lasterketa-fin");
  await page.getByTestId("race-again").click();
  await expect(page.getByTestId("race-count")).toHaveText("0 parejas");
  await page.getByTestId("race-quit").click();
  await expect(page.getByTestId("practice-race")).toBeVisible();

  // Con la escucha desactivada, la práctica de escucha se queda vacía.
  await page.goto("/ajustes");
  await page.getByTestId("setting-listening-hour").click();
  await page.goto("/practica");
  await expect(page.getByTestId("empty-listening")).toBeVisible();
});
