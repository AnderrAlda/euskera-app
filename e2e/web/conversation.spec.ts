// Conversación guiada (roadmap P57): la conversación del txoko por sus dos ramas. En la del «no» se contesta
// escribiendo, con una respuesta que no encaja (aviso) y otra que no se entiende; en la del «sí», hablando con un
// reconocedor de prueba y el micrófono falso de Chromium.
import { expect, test, type Page } from "@playwright/test";
import { skipOnboarding } from "./onboarded";

test.use({ launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] } });

const shooter = (page: Page) => (name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });

async function open(page: Page) {
  await skipOnboarding(page);
  await page.goto("/practica");
  await expect(page.getByRole("heading", { name: "Conversaciones", exact: true })).toBeVisible();
  await page.getByTestId("open-conversation-c_txokoa").click();
  await expect(page.getByTestId("talk-turn-0")).toContainText("Mikel");
  await expect(page.getByTestId("talk-turn-0")).toContainText("Gaur afaria txokoan?");
}

const write = async (page: Page, text: string) => {
  await page.getByTestId("talk-input").fill(text);
  await page.getByTestId("talk-send").click();
};

test("rama del no, escribiendo: aviso si la respuesta no encaja y ayuda si no se entiende", async ({ page }) => {
  const shot = shooter(page);
  await open(page);
  // Sin motor de voz no se ofrece hablar.
  await expect(page.getByTestId("talk-speak")).toHaveCount(0);
  await expect(page.getByTestId("talk-hint-1")).toContainText("Hoy no puedo");

  // Algo que no se parece a ninguna respuesta: no avanza y enseña las respuestas en euskera.
  await write(page, "kaixo");
  await expect(page.getByTestId("talk-missed")).toContainText("Mikel no te ha entendido");
  await expect(page.getByTestId("talk-hint-1")).toContainText("Gaur ezin dut, lana daukat.");
  await expect(page.getByTestId("talk-turn-1")).toHaveCount(0);

  // Una respuesta de bar: queda dicha, con su aviso, y Mikel sigue esperando la de la cena.
  await write(page, "Nik kafe bat nahi dut");
  await expect(page.getByTestId("talk-feedback-1")).toContainText("te pregunta si vienes a cenar");
  await expect(page.getByTestId("talk-missed")).toHaveCount(0);
  await expect(page.getByTestId("talk-turn-2")).toHaveCount(0);

  await write(page, "gaur ezin dut, lana daukat");
  await expect(page.getByTestId("talk-turn-2")).toContainText("Gaur ezin dut, lana daukat.");
  await expect(page.getByTestId("talk-turn-3")).toContainText("Lasai, beste egun batean.");
  await shot("conversacion-no");
  await write(page, "Ederki, gero arte!");
  await expect(page.getByTestId("talk-done")).toBeVisible();
  await expect(page.getByTestId("talk-turn-4")).toContainText("Tú");
  await shot("conversacion-no-fin");
});

test("rama del sí, hablando: lo que se oye elige la rama", async ({ page }) => {
  const shot = shooter(page);
  await page.addInitScript((says: string[]) => {
    const w = window as unknown as { __speechRecognizer: { transcribe: (uri: string) => Promise<string> } };
    w.__speechRecognizer = { transcribe: async () => says.shift() ?? "" };
  }, ["zortzietan han nago", "lagun bat ekarriko dut"]);
  await open(page);

  for (const [turn, text] of [[2, "Zer ekarriko duzu?"], [4, "Ederki, gero arte!"]] as const) {
    await page.getByTestId("talk-speak").click();
    await page.getByTestId("talk-stop").click();
    await expect(page.getByTestId(`talk-turn-${turn}`)).toContainText(text);
  }
  await expect(page.getByTestId("talk-turn-1")).toContainText("Zortzietan han nago.");
  await expect(page.getByTestId("talk-turn-3")).toContainText("Lagun bat ekarriko dut.");
  await expect(page.getByTestId("talk-done")).toBeVisible();
  await shot("conversacion-si");
});
