// Sincronización (roadmap P42): lo practicado sin red en un navegador sube al reconectar, y otro navegador con la
// misma cuenta ve el mismo XP y la misma racha. Supabase se simula con page.route (fakeSupabase.ts).
import { devices, expect, test } from "@playwright/test";
import { fakeAuth, fakeProgressServer, signIn } from "./fakeSupabase";
import { passFirstLesson } from "./l1";
import { skipOnboarding } from "./onboarded";

test("practica sin red en un navegador y el otro ve el mismo XP y la misma racha", async ({ page, browser, baseURL }) => {
  const out = process.env.OUT;
  const server = fakeProgressServer();

  // Primer navegador: entra con la cuenta y hace la lección sin red.
  await fakeAuth(page);
  await server.attach(page);
  await skipOnboarding(page);
  await signIn(page);
  await page.goto("/leccion/u_a1_01/l1");
  await expect(page.getByTestId("prompt")).toBeVisible();
  await page.context().setOffline(true);
  server.offline = true;
  await passFirstLesson(page);
  await page.waitForTimeout(500);
  expect(server.rows.filter((r) => r.type === "lesson_done")).toEqual([]);

  // Vuelve la red: la cola sube lo pendiente sin recargar la app.
  await page.context().setOffline(false);
  server.offline = false;
  await expect.poll(() => server.rows.filter((r) => r.type === "lesson_done").length, { timeout: 15_000 }).toBe(1);
  const done = server.rows.find((r) => r.type === "lesson_done")!;
  expect(done.user_id).toBe("00000000-0000-4000-8000-000000000041");
  await page.goto("/perfil");
  const xp = (await page.getByTestId("profile-xp").textContent())!;
  const streak = (await page.getByTestId("profile-streak").textContent())!;
  expect(xp).toMatch(/^Urratsak: [1-9]\d*$/);
  expect(streak).toBe("Bidea: 1 día");
  await page.screenshot({ path: `${out}/44-sync-navegador-1.png` });

  // Segundo navegador, sin progreso: al entrar con la misma cuenta baja los eventos.
  const other = await browser.newContext({ ...devices["iPhone 15"], baseURL });
  const page2 = await other.newPage();
  await fakeAuth(page2);
  await server.attach(page2);
  await skipOnboarding(page2);
  await page2.goto("/perfil");
  await expect(page2.getByTestId("profile-xp")).toHaveText("Urratsak: 0");
  await signIn(page2);
  await page2.goto("/perfil");
  await expect(page2.getByTestId("profile-xp")).toHaveText(xp);
  await expect(page2.getByTestId("profile-streak")).toHaveText(streak);
  await page2.screenshot({ path: `${out}/45-sync-navegador-2.png` });

  // Subir otra vez no duplica nada en el servidor.
  const count = server.rows.length;
  await page2.reload();
  await expect(page2.getByTestId("profile-xp")).toHaveText(xp);
  expect(server.rows).toHaveLength(count);
  await other.close();
});
