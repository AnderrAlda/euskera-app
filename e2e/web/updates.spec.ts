// Paquetes publicados (roadmap P46): la app lee el manifiesto al abrirse, descarga la versión nueva y la usa
// sin reinstalar; la lección descargada se hace después sin red. El servidor de paquetes se simula aquí con
// page.route; la publicación real en Supabase Storage la prueban pipeline/src/publish.test.ts y la
// verificación en vivo del PR. La exportación web lleva EXPO_PUBLIC_PACKS_URL=<origen>/packs (verify-web.sh).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { buildTiles, passMatchBlankDialogue } from "./l1";
import { skipOnboarding } from "./onboarded";

const a1 = JSON.parse(readFileSync(join(__dirname, "../../apps/mobile/src/course/packs/A1.json"), "utf8"));
const VERSION = "feedc0ffee00";
const published = structuredClone(a1);
published.version = VERSION;
published.units[0].title = "Lo de siempre, versión publicada";
published.sentences.find((s: { id: string }) => s.id === "s_nik_kafea").es = ["[yo|] quiero un café solo"];

test("una versión publicada llega sin reinstalar y su lección se hace sin red", async ({ page, context }) => {
  const shot = (name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });
  await skipOnboarding(page);
  await page.route("**/packs/manifest.json", (r) => r.fulfill({ json: { A1: { version: VERSION, file: `A1/${VERSION}.json` } } }));
  await page.route(`**/packs/A1/${VERSION}.json`, (r) => r.fulfill({ json: published }));

  // Abrir la app: pinta el paquete incluido y, al llegar el publicado, el camino cambia solo.
  await page.goto("/");
  await expect(page.getByTestId("unit-u_a1_01")).toContainText("Lo de siempre, versión publicada");
  await shot("12-paquete-publicado");

  // Reabrir con el servidor de paquetes caído: sigue la versión descargada.
  await page.unrouteAll();
  await page.route("**/packs/**", (r) => r.abort("internetdisconnected"));
  await page.reload();
  await expect(page.getByTestId("unit-u_a1_01")).toContainText("Lo de siempre, versión publicada");

  // Por enlace directo: la web estática pinta el paquete incluido y, al hidratar, la lección pasa al descargado.
  await page.goto("/leccion/u_a1_01/l1");
  await expect(page.getByTestId("prompt")).toHaveText("Yo quiero un café solo");
  await page.goto("/");
  await expect(page.getByTestId("unit-u_a1_01")).toContainText("Lo de siempre, versión publicada");

  // Sin red, la lección siguiente sale del paquete descargado y se completa.
  await context.setOffline(true);
  await page.getByTestId("lesson-u_a1_01/l1").click();
  await expect(page.getByTestId("prompt")).toHaveText("Yo quiero un café solo");
  await buildTiles(page, ["nik", "kafe", "bat", "nahi", "dut"]);
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
  await page.getByTestId("continue").click();
  await page.getByTestId("answer-input").fill("Hoy voy al monte");
  await page.getByTestId("check").click();
  await page.getByTestId("continue").click();
  await page.getByTestId("option-0").click();
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
  await page.getByTestId("continue").click();
  await passMatchBlankDialogue(page);
  await page.getByTestId("continue").click();
  await expect(page.getByTestId("summary-accuracy")).toHaveText("Precisión: 100 %");
  await shot("13-leccion-sin-red");
  await page.getByTestId("finish").click();
  await expect(page.getByTestId("lesson-u_a1_01/l1-status")).toHaveText("hecha");
});
