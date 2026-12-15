// Ajustes (roadmap P20): con la escucha desactivada, la lección siguiente cambia sus ejercicios de escucha por
// escritura; sin sonido, las frases no suenan solas; el tema se puede fijar.
import { expect, test, type Page } from "@playwright/test";
import { buildTiles, matchAll, pickFirst } from "./l1";
import { skipOnboarding } from "./onboarded";

const shot = (page: Page, name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });

test("sin escucha durante una hora, la l1 trae escritura en lugar de escucha; sin sonido, nada suena solo", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __plays: number };
    w.__plays = 0;
    HTMLMediaElement.prototype.play = function () {
      w.__plays++;
      return Promise.resolve();
    };
  });
  await skipOnboarding(page);
  await page.goto("/perfil");
  await page.getByTestId("open-settings").click();

  await page.getByTestId("setting-listening-hour").click();
  await expect(page.getByTestId("setting-listening-hour")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("setting-listening-text")).toContainText(/Desactivados hasta las \d\d:\d\d\. En su lugar, la lección trae ejercicios de escritura\./);
  await page.getByTestId("setting-sound").click();
  await expect(page.getByTestId("setting-sound-text")).toHaveText("Las frases solo suenan si pulsas «Escuchar».");
  await shot(page, "p20-ajustes");

  // Sigue así al volver a abrir la app.
  await page.goto("/ajustes");
  await expect(page.getByTestId("setting-listening-hour")).toHaveAttribute("aria-checked", "true");

  await page.goto("/");
  await page.getByTestId("lesson-u_a1_01/l1").click();
  await buildTiles(page, ["nik", "kafe", "bat", "nahi", "dut"]);
  await page.getByTestId("check").click();
  await page.getByTestId("continue").click();
  // Traducir al castellano: con sonido sonaría al mostrarse.
  await expect(page.getByText("Escribe en castellano")).toBeVisible();
  await page.getByTestId("answer-input").fill("Hoy voy al monte");
  await page.getByTestId("check").click();
  await page.getByTestId("continue").click();
  await page.getByTestId("option-0").click();
  await page.getByTestId("check").click();
  await page.getByTestId("continue").click();
  await page.getByTestId("option-0").click();
  await page.getByTestId("check").click();
  await page.getByTestId("continue").click();
  await matchAll(page, ["etxe", "mendi", "kafe", "ogi"]);
  await page.getByTestId("continue").click();
  await pickFirst(page);
  await page.getByTestId("continue").click();
  await pickFirst(page);
  await page.getByTestId("continue").click();

  // Donde iban «Escribe lo que oyes» y «Elige lo que oyes», traducir al euskera escribiendo.
  for (const [es, eu] of [[/^un zurito,? por favor$/i, "Zurito bat, mesedez."], [/^hoy hace frío$/i, "Gaur hotz egiten du."]] as const) {
    await expect(page.getByText("Escribe en euskera")).toBeVisible();
    await expect(page.getByTestId("prompt")).toHaveText(es);
    await expect(page.getByTestId("listen")).toHaveCount(0);
    await page.getByTestId("answer-input").fill(eu);
    if (eu.startsWith("Zurito")) await shot(page, "p20-escritura-en-lugar-de-escucha");
    await page.getByTestId("check").click();
    await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
    await page.getByTestId("continue").click();
  }
  await expect(page.getByTestId("reading")).toBeVisible();
  await expect(page.getByText(/lo que oyes/)).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __plays: number }).__plays)).toBe(0);
});

test("el tema oscuro se puede fijar aunque el sistema esté en claro", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await skipOnboarding(page);
  await page.goto("/ajustes");
  const card = page.getByTestId("setting-theme-system");
  await expect(card).toHaveCSS("background-color", "rgb(255, 253, 249)"); // surface claro
  await page.getByTestId("setting-theme-dark").click();
  await expect(page.getByTestId("setting-theme-dark")).toHaveAttribute("aria-checked", "true");
  await expect(card).toHaveCSS("background-color", "rgb(27, 34, 39)"); // surface oscuro
  await shot(page, "p20-tema-oscuro");
});
