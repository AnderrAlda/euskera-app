// Avatar personalizable (roadmap P39): cambiar dos prendas (una gratis y otra comprada con moneda) y verlas tras recargar.
// La moneda sale de /proba: cada acierto registra una lección, que da RULES.LESSON_COINS.
import { AVATAR_PIECES, RULES } from "@euskera/core";
import { expect, test } from "@playwright/test";
import { skipOnboarding } from "./onboarded";

const PRICE = AVATAR_PIECES.find((p) => p.id === "betaurrekoak")!.price;

test("cambiar dos prendas del avatar y verlas tras reiniciar", async ({ page }) => {
  const shot = (name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });
  await skipOnboarding(page);

  // Ganar lo justo para las gafas de sol.
  await page.goto("/proba");
  await page.getByTestId("option-Kaixo").click();
  const lessons = Math.ceil(PRICE / RULES.LESSON_COINS);
  for (let n = 1; n <= lessons; n++) {
    await page.getByTestId("check").click();
    await expect(page.getByTestId("progress")).toContainText(`Urratsak: ${n * 10} ·`);
  }

  await page.goto("/perfil");
  await expect(page.getByTestId("profile-avatar").getByTestId("avatar-piece-kamiseta")).toBeVisible();
  await page.getByTestId("open-avatar").click();
  await expect(page.getByTestId("avatar-coins")).toHaveText(`${lessons * RULES.LESSON_COINS} txanpon`);

  // Lo de pago no se puede llevar sin comprarlo; lo gratis, sí.
  await expect(page.getByTestId("wear-betaurrekoak")).toHaveCount(0);
  await expect(page.getByTestId("buy-neoprenoa")).toBeDisabled();
  const neoprene = AVATAR_PIECES.find((p) => p.id === "neoprenoa")!.price;
  await expect(page.getByTestId("piece-neoprenoa")).toContainText(`Te faltan ${neoprene - lessons * RULES.LESSON_COINS} txanpon.`);
  await page.getByTestId("wear-jertsea").click();
  await expect(page.getByTestId("wear-jertsea")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("avatar-preview").getByTestId("avatar-piece-jertsea")).toBeVisible();

  await page.getByTestId("buy-betaurrekoak").click();
  await expect(page.getByTestId("avatar-said")).toHaveText("Comprado: Eguzkitako betaurrekoak. Tócalo para ponértelo.");
  await expect(page.getByTestId("avatar-coins")).toHaveText(`${lessons * RULES.LESSON_COINS - PRICE} txanpon`);
  await page.getByTestId("wear-betaurrekoak").click();
  await expect(page.getByTestId("wear-betaurrekoak")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("avatar-preview").getByTestId("avatar-piece-betaurrekoak")).toBeVisible();
  await shot("39-avatar-editor");

  // Tras reiniciar, sigue igual en el editor y en el perfil.
  await page.reload();
  const preview = page.getByTestId("avatar-preview");
  await expect(preview.getByTestId("avatar-piece-jertsea")).toBeVisible();
  await expect(preview.getByTestId("avatar-piece-betaurrekoak")).toBeVisible();
  await expect(preview.getByTestId("avatar-piece-kamiseta")).toHaveCount(0);
  await expect(preview).toHaveAccessibleName("Tu avatar lleva: Jertsea, Eguzkitako betaurrekoak");
  await page.goto("/perfil");
  const profile = page.getByTestId("profile-avatar");
  await expect(profile.getByTestId("avatar-piece-jertsea")).toBeVisible();
  await expect(profile.getByTestId("avatar-piece-betaurrekoak")).toBeVisible();
  await shot("39-avatar-perfil");
});
