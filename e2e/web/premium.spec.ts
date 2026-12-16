// Planes premium (roadmap P66) con la tienda de pruebas de la web: el paywall enseña los dos planes, la prueba
// gratuita con su fecha de cobro, el plan familiar y cómo cancelar; la compra da Arnasak sin límite y sigue al recargar.
import { expect, test, type Page } from "@playwright/test";
import { buildTiles, matchAll } from "./l1";
import { skipOnboarding } from "./onboarded";

const shot = (page: Page, name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });

async function wrong(page: Page) {
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toHaveText("No es correcto");
  await expect(page.getByTestId("lives")).toHaveText("♥ ∞");
  await page.getByTestId("continue").click();
}

test("el paywall explica los planes sin trucos y la compra de prueba da Arnasak sin límite", async ({ page }) => {
  await skipOnboarding(page);
  await page.goto("/ajustes");
  await page.getByTestId("open-premium").click();

  await expect(page.getByTestId("premium-free")).toContainText("la explicación de cada error");
  await expect(page.getByTestId("premium-sandbox")).toBeVisible();
  await expect(page.getByTestId("plan-premium")).toContainText("Arnasak sin límite");
  await expect(page.getByTestId("plan-premium")).not.toContainText("IA");
  await expect(page.getByTestId("plan-premium_ia")).toContainText("Conversación hablada con un personaje, con IA");
  await expect(page.getByTestId("plan-premium_ia")).toContainText("Llamada con un personaje");
  await expect(page.getByTestId("terms-premium_month")).toContainText(/^7 días gratis\. Hoy no pagas nada; si no cancelas antes del \d+ de \w+, ese día se cobran 4,99 € y luego cada mes\.$/);
  await expect(page.getByTestId("plan-premium")).toContainText("En familia, al año");
  await expect(page.getByTestId("premium-cancel")).toContainText("Si cancelas durante la prueba no se cobra nada");
  await expect(page.getByTestId("premium-active")).toHaveCount(0);
  await shot(page, "p66-paywall");

  await page.getByTestId("buy-premium_month").click();
  await expect(page.getByTestId("premium-status")).toHaveText("Ya tienes Urrats Plus.");
  await expect(page.getByTestId("premium-active")).toContainText("Tienes Urrats Plus");
  await expect(page.getByTestId("premium-active")).toContainText(/Prueba gratuita hasta el .+\. Se renueva sola si no cancelas\./);
  await expect(page.getByTestId("buy-premium_month")).toBeDisabled();
  await shot(page, "p66-comprado");

  // La caché del dispositivo: sigue siendo premium al volver a abrir la app, sin preguntar a nadie.
  await page.goto("/premium");
  await expect(page.getByTestId("premium-active")).toContainText("Tienes Urrats Plus");

  // Con premium, fallar en una lección no gasta Arnasak: tras cinco fallos la lección sigue.
  await page.goto("/");
  await page.getByTestId("lesson-u_a1_01/l1").click();
  await expect(page.getByTestId("lives")).toHaveText("♥ ∞");
  await buildTiles(page, ["ni", "kafe", "bat", "nahi", "dut"]);
  await wrong(page);
  await page.getByTestId("answer-input").fill("Mañana como pan");
  await wrong(page);
  await page.getByTestId("option-1").click();
  await wrong(page);
  await page.getByTestId("option-1").click();
  await wrong(page);
  await matchAll(page, ["etxe", "mendi", "kafe", "ogi"]);
  await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
  await page.getByTestId("continue").click();
  await page.getByTestId("option-1").click();
  await wrong(page); // el quinto: sin premium, aquí se acaban las Arnasak (rewards.spec)
  await expect(page.getByTestId("lives")).toHaveText("♥ ∞");
  await expect(page.getByTestId("out-of-lives")).toHaveCount(0);
  await shot(page, "p66-sin-limite");
});
