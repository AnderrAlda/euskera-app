// Programa de audio (roadmap P56): el episodio de muestra suena entero él solo, segmento tras segmento, se puede
// pausar y enseñar el texto, y al final llegan las preguntas (una fallada, que explica el fallo, y dos acertadas).
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { skipOnboarding } from "./onboarded";

const a1 = JSON.parse(readFileSync(join(__dirname, "../../apps/mobile/src/course/packs/A1.json"), "utf8"));
const clip = (id: string) => (a1.audio.clips as Record<string, { file: string }>)[id].file;
const SEGMENTS = ["s_ep_egun_on", "s_ep_azoka", "s_ep_tomateak", "s_ep_euria", "s_ep_jon", "s_ep_agur"];
type Play = { src: string; ok: boolean | string | null };

const shooter = (page: Page) => (name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });

test("el episodio de muestra suena entero, se pausa y acaba con sus preguntas", async ({ page }) => {
  test.setTimeout(90_000);
  const shot = shooter(page);
  // Cada `play()` deja constancia de qué sonó y de si el navegador pudo reproducirlo.
  await page.addInitScript(() => {
    const plays: Play[] = ((window as unknown as { __plays: Play[] }).__plays = []);
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      const rec: Play = { src: this.src, ok: null };
      plays.push(rec);
      const p = play.call(this);
      p.then(() => (rec.ok = true), (e: unknown) => (rec.ok = String(e)));
      return p;
    };
  });
  const plays = () => page.evaluate(() => (window as unknown as { __plays: Play[] }).__plays);
  const played = async () =>
    (await plays()).map((p) => {
      const m = p.src.match(/([0-9a-f]{64})(?:\.[0-9a-f]+)?\.wav/);
      return m && `${m[1]}.wav`;
    });
  await skipOnboarding(page);

  // La pestaña de práctica tiene el programa de audio.
  await page.goto("/practica");
  await expect(page.getByRole("heading", { name: "Programa de audio" })).toBeVisible();
  await expect(page.getByTestId("episode-ep_auzoko_irratia")).toContainText("A1 · 6 partes");
  await page.getByTestId("open-episode-ep_auzoko_irratia").click();

  // Al abrir no suena nada; el texto está oculto hasta que se pide.
  const part = page.getByTestId("episode-part");
  await expect(part).toHaveText("Parte 1 de 6");
  await expect(page.getByText("Itziar", { exact: true })).toBeVisible();
  await expect(page.getByTestId("episode-text")).toHaveCount(0);
  await page.getByTestId("episode-text-toggle").click();
  await expect(page.getByTestId("episode-text")).toHaveText("Egun on, auzoa! Itziar naiz.");
  expect(await plays()).toEqual([]);

  // Escuchar y pausar: la parte no avanza mientras está en pausa (con carga, el primer clip puede acabar antes de la pausa).
  await page.getByTestId("episode-play").click();
  await expect(part).toHaveText(/^Parte \d de 6 · sonando$/);
  await page.getByTestId("episode-play").click();
  await expect(part).toHaveText(/^Parte \d de 6$/);
  const paused = await part.textContent();
  await page.waitForTimeout(3000);
  await expect(part).toHaveText(paused!);
  while (await page.getByTestId("episode-prev").isEnabled()) await page.getByTestId("episode-prev").click();
  await expect(part).toHaveText("Parte 1 de 6");

  // Escuchar otra vez desde el principio: suena todo seguido, cada segmento al acabar el anterior.
  const before = (await plays()).length;
  await page.getByTestId("episode-play").click();
  await expect(part).toHaveText("Parte 2 de 6 · sonando", { timeout: 15_000 });
  await expect(page.getByTestId("episode-text")).toHaveText("Gaur azoka dago plazan.");
  await shot("episodio-sonando");
  await expect(part).toHaveText("Programa terminado", { timeout: 60_000 });
  expect((await played()).slice(before)).toEqual(SEGMENTS.map(clip));
  expect((await plays()).every((p) => p.ok === true)).toBe(true);

  // Las preguntas: la primera se falla y explica por qué; las otras dos, bien.
  await page.getByTestId("episode-to-questions").click();
  await expect(page.getByTestId("episode-question")).toHaveText("Pregunta 1 de 3");
  await page.getByTestId("option-1").click();
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveText("No es correcto");
  await expect(page.getByTestId("why")).toContainText("gaur (hoy)");
  await shot("episodio-pregunta");
  for (const n of [2, 3]) {
    await page.getByTestId("episode-continue").click();
    await expect(page.getByTestId("episode-question")).toHaveText(`Pregunta ${n} de 3`);
    await page.getByTestId("option-0").click();
    await page.getByTestId("check").click();
    await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
  }
  await expect(page.getByTestId("episode-continue")).toHaveText("Terminar");
  await page.getByTestId("episode-continue").click();
  await expect(page.getByTestId("episode-done")).toBeVisible();
  await expect(page.getByTestId("episode-score")).toHaveText("2 de 3 preguntas bien");
  await page.getByTestId("episode-back").click();
  await expect(page.getByTestId("open-episode-ep_auzoko_irratia")).toBeVisible();
});

test("las partes se saltan a mano y un episodio que no existe tiene salida", async ({ page }) => {
  await skipOnboarding(page);
  await page.goto("/episodio?e=ep_auzoko_irratia");
  await expect(page.getByTestId("episode-prev")).toBeDisabled();
  for (let i = 2; i <= 6; i++) {
    await page.getByTestId("episode-next").click();
    await expect(page.getByTestId("episode-part")).toHaveText(`Parte ${i} de 6`);
  }
  await page.getByTestId("episode-prev").click();
  await expect(page.getByTestId("episode-part")).toHaveText("Parte 5 de 6");
  await page.getByTestId("episode-next").click();
  await page.getByTestId("episode-next").click();
  await expect(page.getByTestId("episode-part")).toHaveText("Programa terminado");
  await expect(page.getByTestId("episode-to-questions")).toBeVisible();

  await page.goto("/episodio?e=no_existe");
  await expect(page.getByTestId("episode-missing")).toBeVisible();
});
