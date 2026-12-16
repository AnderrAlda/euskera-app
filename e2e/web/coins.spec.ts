// Compra de moneda (roadmap P68) con la tienda de pruebas de la web: un paquete pagado entra como evento en el registro,
// el saldo lo suma y sigue al recargar, y con él se compra en la tienda lo que antes no llegaba.
import { COIN_PACKS, RULES } from "@euskera/core";
import { expect, test, type Page } from "@playwright/test";
import { skipOnboarding } from "./onboarded";

const shot = (page: Page, name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });
const medium = COIN_PACKS.find((p) => p.id === "coins_medium")!;

test("comprar un paquete de monedas suma al saldo y deja comprar en la tienda", async ({ page }) => {
  await skipOnboarding(page);
  await page.goto("/tienda");
  await expect(page.getByTestId("coins")).toHaveText("0 txanpon");
  await expect(page.getByTestId("buy-shield")).toBeDisabled();
  await expect(page.getByTestId("coin-sandbox")).toBeVisible();
  for (const p of COIN_PACKS) await expect(page.getByTestId(`pack-${p.id}`)).toContainText(`${p.coins} txanpon`);
  await expect(page.getByTestId("buy-coins_medium")).toHaveText("Comprar por 4,99 €");
  await expect(page.getByTestId("pack-coins_medium")).toContainText(`Incluye ${medium.bonus} txanpon de regalo.`);
  await shot(page, "p68-paquetes");

  await page.getByTestId("buy-coins_medium").click();
  await expect(page.getByTestId("coin-status")).toHaveText(`Comprado: ${medium.coins} txanpon.`);
  await expect(page.getByTestId("coins")).toHaveText(`${medium.coins} txanpon`);
  await shot(page, "p68-comprado");

  // El saldo sale del registro: sigue al volver a abrir la app, y paga un protector.
  await page.goto("/tienda");
  await expect(page.getByTestId("coins")).toHaveText(`${medium.coins} txanpon`);
  await page.getByTestId("buy-shield").click();
  await expect(page.getByTestId("bought")).toBeVisible();
  await expect(page.getByTestId("coins")).toHaveText(`${medium.coins - RULES.PRICES.shield} txanpon`);
});
