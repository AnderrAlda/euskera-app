// Ejecutor de lecciones (roadmap P15): la lección 1 de la unidad de muestra desde el camino, con un fallo,
// cinco aciertos y el resumen. El XP del resumen es el que da `derive` sobre los eventos de esa lección.
import { derive, eventId, instant, parseLocalDay, RULES, type EventBody } from "@euskera/core";
import { expect, test } from "@playwright/test";
import { buildTiles, passRest } from "./l1";
import { skipOnboarding } from "./onboarded";

test("una lección de principio a fin con un fallo y un acierto", async ({ page }) => {
  const shot = (name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });
  await skipOnboarding(page);
  await page.goto("/");
  await page.getByTestId("lesson-u_a1_01/l1").click();

  // 1. Traducir al euskera con el banco de fichas, con el error previsto del ergativo (la ficha de relleno «ni»).
  await expect(page.getByTestId("prompt")).toHaveText("Yo quiero un café");
  await expect(page.getByTestId("lives")).toHaveText("♥ 5");
  await buildTiles(page, ["ni", "kafe", "bat", "nahi", "dut"]);
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveText("No es correcto");
  await expect(page.getByTestId("best")).toHaveText("Nik kafe bat nahi dut.");
  await expect(page.getByTestId("why")).toContainText("ergativo");
  await expect(page.getByTestId("lives")).toHaveText("♥ 4");
  await shot("07-leccion-fallo");
  await page.getByTestId("continue").click();

  // 2. Traducir al castellano: un acierto.
  await expect(page.getByTestId("prompt")).toHaveText("Gaur mendira noa.");
  await expect(page.getByTestId("cultural-note")).toHaveCount(0);
  // Pista por palabra (P17): tocar «mendira» muestra lema, sufijo, glosa y caso; otro toque la cierra.
  await expect(page.getByTestId("hint")).toHaveCount(0);
  await page.getByTestId("word-1").click();
  await expect(page.getByTestId("word-1")).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByTestId("hint")).toContainText("mendira = mendi + -ra (al monte)");
  await expect(page.getByTestId("hint")).toContainText("Adlativo (-ra)");
  await shot("18-pista-mendira");
  await page.getByTestId("word-1").click();
  await expect(page.getByTestId("hint")).toHaveCount(0);
  await page.getByTestId("answer-input").fill("Hoy voy al monte");
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
  // La frase lleva nota cultural: aparece tras responder (P25).
  await expect(page.getByTestId("cultural-note")).toContainText("Nota cultural");
  await expect(page.getByTestId("cultural-note")).toContainText("Subir al monte");
  await shot("08-leccion-acierto");
  await page.getByTestId("continue").click();

  // 3. Elegir la traducción: otro acierto.
  await expect(page.getByText("Elige la traducción")).toBeVisible();
  await page.getByTestId("option-0").click();
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
  await page.getByTestId("continue").click();

  // 4-8. Elegir la imagen, emparejar, completar el hueco, completar el diálogo y leer y responder: aciertos.
  await passRest(page, shot);
  // Doble toque en el último «Continuar»: la lección se registra una sola vez.
  await page.getByTestId("continue").dblclick();

  // Resumen: el XP coincide con derive sobre los mismos eventos (un error rompe la lección perfecta; combo de 7).
  const day = parseLocalDay("2026-01-01");
  const bodies: EventBody[] = [
    { type: "answer", verdict: "wrong", words: [], tags: [] },
    { type: "lesson_done", lesson: "u_a1_01/l1", xp: RULES.LESSON_XP, perfect: false, combo: 7 },
  ];
  const events = bodies.map((b, i) => ({ ...b, id: eventId(`e${i}`), day, at: instant(i) }));
  const { xp } = derive(events, day, instant(1));
  await expect(page.getByTestId("summary-xp")).toHaveText(`+${xp} urrats`);
  await expect(page.getByTestId("summary-accuracy")).toHaveText("Precisión: 88 %");
  await expect(page.getByTestId("summary-time")).toHaveText(/^Tiempo: \d+:\d\d$/);
  await shot("09-leccion-resumen");

  await page.getByTestId("finish").click();
  await expect(page.getByTestId("lesson-u_a1_01/l1-status")).toHaveText("hecha");
  await expect(page.getByTestId("lesson-u_a1_01/l_mastery-status")).toHaveText("abierta");
});
