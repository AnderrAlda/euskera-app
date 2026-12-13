// Misiones diarias (roadmap P37): completar una misión y reclamar su premio, que llega al saldo de la tienda.
// El reloj se fija en un día cuya misión fácil es «Termina 1 lección»; una respuesta buena en /proba la completa.
import { addDays, dailyQuests, parseLocalDay, RULES } from "@euskera/core";
import { expect, test } from "@playwright/test";
import { skipOnboarding } from "./onboarded";

let day = parseLocalDay("2026-12-01");
while (dailyQuests(day)[0]!.id !== "lessons_1") day = addDays(day, 1);
const [easy, ...rest] = dailyQuests(day);

test("una misión hecha se reclama una vez y su premio llega a la tienda", async ({ page }) => {
  const shot = (name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });
  await page.clock.setFixedTime(new Date(`${day}T12:00:00`));
  await skipOnboarding(page);

  // Sin practicar: nada que reclamar; el reto del mes empieza de cero.
  await page.goto("/misiones");
  await expect(page.getByTestId(`quest-progress-${easy!.id}`)).toHaveText(`0 / 1 · ${easy!.coins} txanpon`);
  await expect(page.getByTestId(`claim-${easy!.id}`)).toBeDisabled();
  await expect(page.getByTestId("monthly-progress")).toHaveText(/^0 \/ \d+ misiones hechas este mes$/);

  // Una lección en /proba.
  await page.goto("/proba");
  await page.getByTestId("option-Kaixo").click();
  await page.getByTestId("check").click();
  await expect(page.getByTestId("progress")).toContainText("Urratsak: 10");

  await page.goto("/misiones");
  await expect(page.getByTestId(`quest-progress-${easy!.id}`)).toHaveText(`1 / 1 · ${easy!.coins} txanpon`);
  await expect(page.getByTestId("monthly-progress")).toHaveText(/^1 \/ \d+ misiones hechas este mes$/);
  for (const q of rest) await expect(page.getByTestId(`claim-${q!.id}`)).toBeDisabled();
  await shot("27-mision-hecha");

  // Un doble toque reclama una sola vez.
  const coins = RULES.LESSON_COINS + easy!.coins;
  await page.getByTestId(`claim-${easy!.id}`).dblclick();
  await expect(page.getByTestId(`quest-claimed-${easy!.id}`)).toHaveText("Premio reclamado");
  await expect(page.getByTestId("claimed")).toHaveText(`+${easy!.coins} txanpon. Ahora tienes ${coins} txanpon.`);
  await shot("28-mision-reclamada");

  // Tras recargar sigue reclamada y el saldo de la tienda la incluye.
  await page.reload();
  await expect(page.getByTestId(`quest-claimed-${easy!.id}`)).toBeVisible();
  await page.goto("/tienda");
  await expect(page.getByTestId("coins")).toHaveText(`${coins} txanpon`);
});
