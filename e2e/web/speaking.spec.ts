// Hablar (roadmap P32): leer una frase en voz alta y recibir el veredicto del ADR 0006. El micrófono es el falso de
// Chromium, que reproduce el clip de «Kafe bat, mesedez.» del paquete. El reconocedor es uno de prueba: decodifica la
// grabación de verdad y, si se oyó algo, devuelve la transcripción que fija el test (el motor ONNX llega con su modelo).
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildTiles, passRest } from "./l1";
import { skipOnboarding } from "./onboarded";

const a1 = JSON.parse(readFileSync(join(__dirname, "../../apps/mobile/src/course/packs/A1.json"), "utf8"));
const clip = join(__dirname, "../../apps/mobile/assets/audio", a1.audio.clips.s_kafe_mesedez.file);
test.use({ launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${clip}`] } });

type Heard = { seconds: number; rms: number };
const heard = (page: Page) => page.evaluate(() => (window as unknown as { __heard: Heard[] }).__heard);

async function fakeRecognizer(page: Page, transcripts: string[]) {
  await page.addInitScript((says: string[]) => {
    const w = window as unknown as { __heard: Heard[]; __speechRecognizer: { transcribe: (uri: string) => Promise<string> } };
    w.__heard = [];
    w.__speechRecognizer = {
      transcribe: async (uri) => {
        const audio = await new AudioContext().decodeAudioData(await (await fetch(uri)).arrayBuffer());
        const s = audio.getChannelData(0);
        const rms = Math.sqrt(s.reduce((a, x) => a + x * x, 0) / s.length);
        w.__heard.push({ seconds: audio.duration, rms });
        return rms > 0.001 ? (says.shift() ?? "") : "";
      },
    };
  }, transcripts);
}

/** La l1 hasta el primer ejercicio de habla. */
async function toSpeaking(page: Page, speaking: () => Promise<unknown>) {
  await skipOnboarding(page);
  await page.goto("/");
  await page.getByTestId("lesson-u_a1_01/l1").click();
  await buildTiles(page, ["nik", "kafe", "bat", "nahi", "dut"]);
  await page.getByTestId("check").click();
  await page.getByTestId("continue").click();
  await page.getByTestId("answer-input").fill("Hoy voy al monte");
  await page.getByTestId("check").click();
  await page.getByTestId("continue").click();
  await page.getByTestId("option-0").click();
  await page.getByTestId("check").click();
  await page.getByTestId("continue").click();
  await passRest(page, undefined, speaking);
}

test("leer en voz alta y decir lo que se ve: el veredicto perdona el acento castellano", async ({ page }, info) => {
  await fakeRecognizer(page, ["kafe bat meseses", "ogia"]);
  await toSpeaking(page, async () => {
    await expect(page.getByText("Lee en voz alta")).toBeVisible();
    await expect(page.getByTestId("prompt")).toHaveText("Kafe bat, mesedez.");
    await page.getByTestId("speak-start").click();
    await expect(page.getByTestId("speak-stop")).toBeVisible();
    await expect(page.getByTestId("recording")).toHaveText("Grabando…");
    await page.waitForTimeout(1500);
    await page.getByTestId("speak-stop").click();
    await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
    await expect(page.getByTestId("heard")).toHaveText("Se oyó: «kafe bat meseses»");
    await page.screenshot({ path: info.outputPath("p32-hablar.png") });
    await page.getByTestId("continue").click();

    // Decir la imagen; sin «Parar», la grabación se corta sola a los 5 s.
    await expect(page.getByText("Di en euskera lo que ves")).toBeVisible();
    await expect(page.getByTestId("illustration-img_ogi")).toBeVisible();
    await page.getByTestId("speak-start").click();
    await expect(page.getByTestId("verdict")).toHaveText("¡Bien!", { timeout: 10_000 });
    await expect(page.getByTestId("prompt")).toHaveText("ogi");
    await page.getByTestId("continue").click();
  });
  const [spoken, said] = await heard(page);
  expect(spoken.rms).toBeGreaterThan(0.001); // el micrófono grabó el clip, no silencio
  expect(spoken.seconds).toBeGreaterThan(1);
  expect(said.seconds).toBeGreaterThan(4);
  expect(said.seconds).toBeLessThan(6);
});

test("leer otra frase: el veredicto no la acepta y da la correcta", async ({ page }, info) => {
  await fakeRecognizer(page, ["zurito bat", "ogia"]);
  await toSpeaking(page, async () => {
    await page.getByTestId("speak-start").click();
    await page.waitForTimeout(1000);
    await page.getByTestId("speak-stop").click();
    await expect(page.getByTestId("best")).toHaveText("Kafe bat, mesedez.");
    await expect(page.getByTestId("verdict")).not.toHaveText("¡Bien!");
    await page.screenshot({ path: info.outputPath("p32-hablar-mal.png") });
    await page.getByTestId("continue").click();
    await page.getByTestId("speak-start").click();
    await expect(page.getByTestId("verdict")).toHaveText("¡Bien!", { timeout: 10_000 });
    await page.getByTestId("continue").click();
  });
});

test("si no se oye nada, pide repetir sin contar un fallo", async ({ page }) => {
  await fakeRecognizer(page, ["", "kafe bat mesedez", "ogia"]);
  await toSpeaking(page, async () => {
    await page.getByTestId("speak-start").click();
    await page.waitForTimeout(1000);
    await page.getByTestId("speak-stop").click();
    await expect(page.getByTestId("speak-error")).toHaveText("No he podido oírte. Prueba otra vez.");
    await expect(page.getByTestId("verdict")).toHaveCount(0);
    await page.getByTestId("speak-start").click();
    await page.waitForTimeout(1000);
    await page.getByTestId("speak-stop").click();
    await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
    await page.getByTestId("continue").click();
    await page.getByTestId("speak-start").click();
    await expect(page.getByTestId("verdict")).toHaveText("¡Bien!", { timeout: 10_000 });
    await page.getByTestId("continue").click();
  });
});
