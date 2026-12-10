// Centro de ayuda (roadmap P82): preguntas frecuentes y un fallo de contenido enviado desde la ayuda, que sube como
// reporte con su tema (el trigger de P47 lo copia a public.reports; eso lo prueban report_topics.test.sql y el live).
import { expect, test } from "@playwright/test";
import { fakeAuth, fakeProgressServer, signIn } from "./fakeSupabase";
import { skipOnboarding } from "./onboarded";

test("abre una pregunta frecuente y envía un fallo de contenido que llega al servidor como reporte", async ({ page }) => {
  const out = process.env.OUT;
  const server = fakeProgressServer();
  await fakeAuth(page);
  await server.attach(page);
  await skipOnboarding(page);

  await page.goto("/perfil");
  await page.getByTestId("open-help").click();
  await expect(page.getByRole("heading", { name: "Ayuda" })).toBeVisible();
  const faq = page.getByTestId("faq-vidas");
  await expect(faq).toHaveAttribute("aria-expanded", "false");
  await faq.click();
  await expect(faq).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByTestId("faq-vidas-answer")).toContainText("Tienes 5. Cada fallo en una lección cuesta una");

  // Sin cuenta se guarda en el móvil y lo dice.
  await expect(page.getByTestId("help-needs-account")).toBeVisible();
  await expect(page.getByTestId("topic-contenido")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("help-send")).toHaveAttribute("aria-disabled", "true");
  await page.getByTestId("help-input").fill("  En la lección 1, «Kaixo» también debería valer como saludo  ");
  await page.getByTestId("help-send").click();
  await expect(page.getByTestId("help-sent")).toHaveText("Guardado. Lo enviaremos en cuanto entres en tu cuenta.");
  await expect(page.getByTestId("help-input")).toHaveValue("");

  // Al entrar en la cuenta sube como reporte de contenido, sin ejercicio.
  await signIn(page);
  await expect.poll(() => server.rows.filter((r) => r.type === "report").length, { timeout: 15_000 }).toBe(1);
  const report = server.rows.find((r) => r.type === "report")!;
  expect(report.body).toEqual({ topic: "contenido", text: "En la lección 1, «Kaixo» también debería valer como saludo" });

  // Con cuenta: otro tema, y la confirmación cambia.
  await page.goto("/ayuda");
  await expect(page.getByTestId("help-needs-account")).toHaveCount(0);
  await page.getByTestId("topic-app").click();
  await expect(page.getByTestId("topic-app")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("topic-contenido")).toHaveAttribute("aria-checked", "false");
  await page.getByTestId("help-input").fill("La pantalla de la tienda tarda en cargar");
  await page.getByTestId("help-send").click();
  await expect(page.getByTestId("help-sent")).toContainText("Recibido.");
  await expect.poll(() => server.rows.filter((r) => r.type === "report").length, { timeout: 15_000 }).toBe(2);
  expect(server.rows.filter((r) => r.type === "report").map((r) => (r.body as { topic: string }).topic)).toEqual(["contenido", "app"]);
  await page.getByTestId("help-sent").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${out}/50-ayuda.png` });
});
