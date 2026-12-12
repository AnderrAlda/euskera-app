// Editar el perfil, el motivo, reiniciar, exportar y borrar la cuenta (roadmap P43). Supabase simulado con
// page.route; el borrado real lo prueban supabase/tests/account_data.test.sql y account.live.test.ts.
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { EMAIL, FAKE_DUELS, fakeAuth, fakeProfileServer, fakeProgressServer, signIn } from "./fakeSupabase";
import { passFirstLesson } from "./l1";
import { skipOnboarding } from "./onboarded";

const shot = (page: Page, name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });

async function download(page: Page) {
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByTestId("export").click()]);
  expect(file.suggestedFilename()).toMatch(/^euskera-datos-\d{4}-\d{2}-\d{2}\.json$/);
  return JSON.parse(readFileSync((await file.path())!, "utf8"));
}

test("sin cuenta: cambia el motivo, reinicia el progreso y exporta todos los eventos", async ({ page }) => {
  await skipOnboarding(page);
  await page.goto("/leccion/u_a1_01/l1");
  await passFirstLesson(page);
  await page.goto("/perfil");
  await expect(page.getByTestId("profile-xp")).toHaveText(/^XP: [1-9]\d*$/);

  await page.goto("/cuenta");
  await expect(page.getByTestId("reason-vivir")).toHaveAttribute("aria-checked", "true");
  await page.getByTestId("reason-trabajo").click();
  await expect(page.getByTestId("reason-trabajo")).toHaveAttribute("aria-checked", "true");
  expect(JSON.parse((await page.evaluate(() => localStorage.getItem("euskera.onboarding.v1")))!).reason).toBe("trabajo");

  await page.getByTestId("reset").click();
  await page.getByTestId("reset-no").click();
  await page.getByTestId("reset").click();
  await page.getByTestId("reset-yes").click();
  await expect(page.getByTestId("reset-done")).toHaveText("Tu progreso empieza de cero.");

  const data = await download(page);
  expect(data.format).toBe("euskera-app/export@1");
  expect(data.account).toBeNull();
  expect(data.preferences.reason).toBe("trabajo");
  const types = data.events.map((e: { type: string }) => e.type);
  expect(types).toContain("lesson_done");
  expect(types.at(-1)).toBe("reset");
  await expect(page.getByTestId("data-status")).toHaveText("Tus datos están en el archivo descargado.");

  await page.goto("/perfil");
  await expect(page.getByTestId("profile-xp")).toHaveText("XP: 0");
  await page.goto("/");
  await expect(page.getByTestId("lesson-u_a1_01/l1-status")).toHaveText("abierta");
});

test("con cuenta: edita el perfil, exporta lo del servidor y borra la cuenta y lo del dispositivo", async ({ page }) => {
  await fakeAuth(page);
  const server = fakeProgressServer();
  await server.attach(page);
  const profiles = await fakeProfileServer(page);
  await skipOnboarding(page);
  await page.goto("/leccion/u_a1_01/l1");
  await passFirstLesson(page);
  await signIn(page);
  await expect.poll(() => server.rows.length).toBeGreaterThan(0);
  // Un evento que solo está en el servidor (de otro dispositivo, de un tipo que esta versión no conoce).
  server.rows.push({ id: "otro-dispositivo", day: "2026-12-01", at: "2026-12-01T10:00:00.000Z", type: "futuro", body: {}, received_at: new Date().toISOString() });

  await page.getByTestId("name-input").fill("  Ane  ");
  await page.getByTestId("avatar-katua").click();
  await page.getByTestId("save-profile").click();
  await expect(page.getByTestId("profile-status")).toHaveText("Guardado.");
  expect(profiles.patches).toEqual([{ display_name: "Ane", avatar: "katua" }]);
  await page.getByTestId("name-input").scrollIntoViewIfNeeded();
  await shot(page, "47-cuenta-perfil");

  const data = await download(page);
  expect(data.account).toMatchObject({ email: EMAIL, displayName: "Ane", avatar: "katua" });
  // P48: lo social también sale (perfil público, código de invitación y seguimientos), y las felicitaciones (P50).
  expect(data.account.social).toEqual({
    profile: { display_name: "Ane", avatar: "katua", hidden: false, leagues: true }, // P54: con los ajustes de privacidad
    inviteCode: "ane000000041",
    follows: [{ follower: "00000000-0000-4000-8000-000000000041", followee: "00000000-0000-4000-8000-000000000042", created_at: "2026-12-10T10:00:00Z" }],
    cheers: [{ sender: "00000000-0000-4000-8000-000000000042", recipient: "00000000-0000-4000-8000-000000000041", gesture: "aupa", occasion: "racha:3", created_at: "2026-12-11T10:00:00Z" }],
    ...FAKE_DUELS, // P52
  });
  const ids = data.events.map((e: { id: string }) => e.id);
  expect(ids[0]).toBe("otro-dispositivo");
  expect(new Set(ids)).toEqual(new Set(server.rows.map((r) => r.id)));

  await page.getByTestId("delete-account").click();
  await page.getByTestId("delete-confirm").scrollIntoViewIfNeeded();
  await shot(page, "48-borrar-cuenta");
  await page.getByTestId("delete-yes").click();
  await expect(page).toHaveURL(/\/bienvenida$/);
  expect(profiles.deleted).toBe(true);
  expect(await page.evaluate(() => localStorage.getItem("euskera.onboarding.v1"))).toBeNull();
  await shot(page, "49-tras-borrar");
});
