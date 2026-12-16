// Compartir (P53): con 7 días seguidos sembrados, el hito «Zazpi egun!» se comparte como imagen (en Chromium sin hoja
// de compartir, se descarga un PNG de 1080×1080), y /racha lleva al resumen del año con el elenco.
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { fakeAuth, fakeProgressServer, signIn } from "./fakeSupabase";
import { skipOnboarding } from "./onboarded";

const shot = (page: Page, name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });

function localDay(n: number) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const lessonRow = (id: string, day: string, n: number) => ({
  id,
  user_id: "00000000-0000-4000-8000-000000000053",
  day,
  // A mediodía, salvo hoy antes de mediodía: un evento en el futuro dejaría el día de hoy sin contar.
  at: new Date(Math.min(Date.parse(`${day}T12:00:00`) + n * 60_000, Date.now() - 1000 + n)).toISOString(),
  type: "lesson_done",
  body: { lesson: "u_a1_01/l1", xp: 10, perfect: false, combo: 0 },
  received_at: new Date(Date.now() - 1000 + n).toISOString(),
});

test("compartir el hito de 7 días y el resumen del año", async ({ page }) => {
  const server = fakeProgressServer();
  const days = [6, 5, 4, 3, 2, 1, 0].map(localDay);
  days.forEach((day, i) => server.rows.push(lessonRow(`seed-${i}`, day, i)));
  await fakeAuth(page);
  await server.attach(page);
  await skipOnboarding(page);
  await signIn(page);
  await page.goto("/");
  await expect(page.getByTestId("streak-milestone")).toContainText("Zazpi egun!");

  await page.getByTestId("share-milestone").click();
  await expect(page.getByTestId("share-text")).toContainText("Zazpi egun!");
  await expect(page.getByTestId("share-text")).toContainText("Una semana entera. Ya es costumbre.");
  await expect(page.getByTestId("share-text")).toContainText("7 egun jarraian euskaraz");
  await expect(page.getByTestId("share-text")).toContainText("7 días seguidos en euskera");
  await expect(page.getByRole("img", { name: /^Zazpi egun!\. 7 egun jarraian euskaraz\. \(Una semana entera/ })).toBeVisible();
  await page.getByTestId("share-image").screenshot({ path: `${process.env.OUT}/p53-imagen-hito.png` });

  const download = page.waitForEvent("download");
  await page.getByTestId("share-send").click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("urrats-bidea-7.png");
  const path = `${process.env.OUT}/p53-descarga-hito.png`;
  await file.saveAs(path);
  const png = readFileSync(path);
  expect(png.subarray(1, 4).toString()).toBe("PNG");
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1080]);
  await expect(page.getByTestId("share-status")).toHaveText("Imagen descargada: ya puedes subirla donde quieras.");
  await shot(page, "p53-compartir-hito");

  await page.goto("/racha");
  await page.getByTestId("share-year").click();
  const year = localDay(0).slice(0, 4);
  const practiced = days.filter((d) => d.startsWith(year)).length;
  await expect(page.getByTestId("share-text")).toContainText(`Nire ${year}. urtea euskaraz`);
  await expect(page.getByTestId("share-text")).toContainText(`${practiced} egunetan ikasi dut`);
  await expect(page.getByTestId("share-text")).toContainText("nirekin egon dira.");
  await expect(page.getByTestId("share-text")).toContainText("han estado conmigo.");
  await page.getByTestId("share-image").screenshot({ path: `${process.env.OUT}/p53-imagen-ano.png` });
});
