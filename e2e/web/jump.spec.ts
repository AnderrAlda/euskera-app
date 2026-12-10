// Saltar adelante (roadmap P24): aprobar el salto deja saltada la unidad sin hacer sus lecciones; suspenderlo no cambia nada.
import { expect, test, type Page } from "@playwright/test";
import { skipOnboarding } from "./onboarded";

const status = (page: Page, lesson: string) => page.getByTestId(`lesson-u_a1_01/${lesson}-status`);

async function jump(page: Page, answer: string) {
  await skipOnboarding(page);
  await page.goto("/");
  await expect(status(page, "l_check")).toHaveText("bloqueada");
  await expect(status(page, "l_jump")).toHaveText("abierta");
  await page.getByTestId("lesson-u_a1_01/l_jump").click();
  await page.getByTestId("answer-input").fill(answer);
  await page.getByTestId("check").click();
  await page.getByTestId("continue").click();
}

test("aprobar el salto desbloquea la unidad sin hacer sus lecciones", async ({ page }) => {
  await jump(page, "Nik kafe bat nahi dut.");
  await expect(page.getByTestId("summary-title")).toHaveText("¡Salto aprobado!");
  await page.getByTestId("finish").click();
  for (const l of ["l1", "l_mastery", "l_check", "l_review"]) await expect(status(page, l)).toHaveText("saltada");
  await expect(status(page, "l_jump")).toHaveText("hecha");
  await page.screenshot({ path: `${process.env.OUT}/24-salto-aprobado.png`, fullPage: true });
  // Lo saltado se puede seguir haciendo.
  await page.getByTestId("lesson-u_a1_01/l_check").click();
  await expect(page.getByTestId("answer-input")).toBeVisible();
});

test("suspender el salto no desbloquea nada", async ({ page }) => {
  await jump(page, "Ni kafe bat nahi dut.");
  await expect(page.getByTestId("summary-title")).toHaveText("Esta vez no ha salido");
  await expect(page.getByTestId("jump-result")).toContainText("80 %");
  await page.getByTestId("finish").click();
  await expect(status(page, "l1")).toHaveText("abierta");
  await expect(status(page, "l_check")).toHaveText("bloqueada");
  await expect(status(page, "l_jump")).toHaveText("abierta");
});
