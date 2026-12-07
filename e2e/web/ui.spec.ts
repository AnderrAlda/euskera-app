// Sistema de diseño (P09) sobre la exportación web: claro, oscuro, letra al 200 % y movimiento reducido.
import { expect, test, type Page } from "@playwright/test";

const shot = (page: Page, name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });

test("muestra en claro, en oscuro y con letra grande", async ({ page }) => {
  await page.goto("/muestra", { waitUntil: "networkidle" });
  await expect(page.getByText("Sistema de diseño")).toBeVisible();
  await expect(page.getByTestId("tarjeta-kaixo")).toHaveAttribute("aria-checked", "true");
  await page.getByTestId("tarjeta-agur").click();
  await expect(page.getByTestId("tarjeta-agur")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("tarjeta-kaixo")).toHaveAttribute("aria-checked", "false");
  await expect(page.getByRole("button", { name: "No disponible" })).toBeDisabled();
  await shot(page, "ui-01-claro");
  await page.getByText("Mecánicas").scrollIntoViewIfNeeded();
  await shot(page, "ui-01b-claro-final");

  await expect(page.locator('[lang="eu"]').first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Jarraitu" }).locator('[lang="eu"]')).toHaveText("Jarraitu");
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "25");
  await page.getByTestId("avanzar").click();
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");

  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.getByText("Sistema de diseño")).toBeVisible();
  await shot(page, "ui-02-oscuro");

  await page.evaluate(() => { document.documentElement.style.zoom = "2"; });
  await page.getByText("Sistema de diseño").scrollIntoViewIfNeeded();
  await shot(page, "ui-03-letra-200");
  await page.getByRole("progressbar").scrollIntoViewIfNeeded();
  await shot(page, "ui-03b-letra-200-progreso");
  const desborde = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(desborde.scroll).toBeLessThanOrEqual(desborde.client);
});

test("con movimiento reducido la barra llega al final sin esperar", async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 390, height: 844 }, baseURL: "http://127.0.0.1:8765" });
  const page = await context.newPage();
  await page.goto("/muestra", { waitUntil: "networkidle" });
  const barra = page.getByRole("progressbar");
  await page.getByTestId("avanzar").click();
  await expect(barra).toHaveAttribute("aria-valuenow", "50");
  const proporcion = () =>
    page.evaluate(() => {
      const f = document.querySelector('[data-testid="progress-fill"]')!.getBoundingClientRect().width;
      const t = document.querySelector('[role="progressbar"]')!.getBoundingClientRect().width;
      return f / t;
    });
  // La animación normal dura 300 ms: a los 150 ms estaría lejos de 0.5.
  await expect.poll(proporcion, { timeout: 150, intervals: [16] }).toBeCloseTo(0.5, 1);
  await context.close();
});
