// Audio sin red y ejercicios de escucha (roadmap P18): la l1 entera sin más red que los archivos de la app,
// y cada frase en euskera suena con su clip del paquete incluido al mostrarse (y otra vez con «Escuchar otra vez»).
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildTiles, passRest } from "./l1";
import { skipOnboarding } from "./onboarded";

const a1 = JSON.parse(readFileSync(join(__dirname, "../../apps/mobile/src/course/packs/A1.json"), "utf8"));
type Play = { src: string; ok: boolean | string | null };
const clip = (id: string) => (a1.audio.clips as Record<string, { file: string }>)[id].file;

test("una lección con escucha completa sin red: las frases suenan con el audio incluido en la app", async ({ page, baseURL }) => {
  // Sin red: solo responde el servidor que hace de binario de la app; todo lo demás (Supabase, la CDN de paquetes) falla.
  const outside: string[] = [];
  await page.context().route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(baseURL!) && !/^\/(packs|supabase)\//.test(new URL(url).pathname)) return route.continue();
    outside.push(url);
    return route.abort("internetdisconnected");
  });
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
  const played = async () => (await plays()).map((p) => {
    // El export web añade su propio hash al nombre: <sha256>.<hash>.wav.
    const m = p.src.match(/([0-9a-f]{64})(?:\.[0-9a-f]+)?\.wav/);
    return m && `${m[1]}.wav`;
  });

  await skipOnboarding(page);
  await page.goto("/");
  await page.getByTestId("lesson-u_a1_01/l1").click();

  // Traducir al euskera no suena: sonaría la respuesta.
  await buildTiles(page, ["nik", "kafe", "bat", "nahi", "dut"]);
  await page.getByTestId("check").click();
  expect(await plays()).toEqual([]);
  await page.getByTestId("continue").click();

  // Traducir al castellano: suena la frase en euskera al mostrarse.
  await expect.poll(played).toEqual([clip("s_gaur_mendira")]);
  await page.getByTestId("answer-input").fill("Hoy voy al monte");
  await page.getByTestId("check").click();
  await page.getByTestId("continue").click();
  await page.getByTestId("option-0").click();
  await page.getByTestId("check").click();
  await page.getByTestId("continue").click();

  await passRest(page, (name) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true }));
  await page.getByTestId("continue").click();
  await expect(page.getByTestId("finish")).toBeVisible();

  // Escribir lo que se oye (al mostrarse y con el botón) y elegir lo que se oye.
  expect(await played()).toEqual([clip("s_gaur_mendira"), clip("s_zurito"), clip("s_zurito"), clip("s_hotz")]);
  await expect.poll(async () => (await plays()).map((p) => p.ok)).toEqual([true, true, true, true]);
  // Los clips vienen del propio binario, no de la red.
  for (const p of await plays()) expect(p.src.startsWith(baseURL!)).toBe(true);
  await page.getByTestId("finish").click();
  await expect(page.getByTestId("lesson-u_a1_01/l1")).toBeVisible();
  console.log(`peticiones fuera de la app bloqueadas: ${outside.length}`);
});
