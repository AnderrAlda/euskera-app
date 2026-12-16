// Editar el perfil, el motivo, reiniciar, exportar y borrar la cuenta (roadmap P43). Supabase simulado con
// page.route; el borrado real lo prueban supabase/tests/account_data.test.sql y account.live.test.ts.
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { EMAIL, FAKE_DUELS, FAKE_PAIRS, fakeAuth, fakeProfileServer, fakeProgressServer, signIn } from "./fakeSupabase";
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
  await expect(page.getByTestId("profile-xp")).toHaveText(/^Urratsak: [1-9]\d*$/);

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
  await expect(page.getByTestId("profile-xp")).toHaveText("Urratsak: 0");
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
    profile: { display_name: "Ane", avatar: "katua" },
    privacy: { hidden: false, leagues: true }, // P54
    inviteCode: "ane000000041",
    follows: [{ follower: "00000000-0000-4000-8000-000000000041", followee: "00000000-0000-4000-8000-000000000042", created_at: "2026-12-10T10:00:00Z" }],
    cheers: [{ sender: "00000000-0000-4000-8000-000000000042", recipient: "00000000-0000-4000-8000-000000000041", gesture: "aupa", occasion: "racha:3", created_at: "2026-12-11T10:00:00Z" }],
    ...FAKE_DUELS, // P52
    ...FAKE_PAIRS, // P51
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
  expect(profiles.removed).toEqual(["00000000-0000-4000-8000-000000000041/avatar.jpg"]); // #133: la foto, antes
  expect(await page.evaluate(() => localStorage.getItem("euskera.onboarding.v1"))).toBeNull();
  await shot(page, "49-tras-borrar");
});

/** Ancho y alto de un JPEG (marcador SOF). */
function jpegSize(b: Buffer) {
  expect([b[0], b[1]]).toEqual([0xff, 0xd8]);
  for (let i = 2; i < b.length; ) {
    const marker = b[i + 1];
    if (marker >= 0xc0 && marker <= 0xc3) return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  throw new Error("JPEG sin SOF");
}

test("con cuenta: sube su foto de perfil recortada y pequeña, la usa y al borrar la cuenta se borra antes (#133)", async ({ page }) => {
  await fakeAuth(page);
  const profiles = await fakeProfileServer(page);
  await skipOnboarding(page);
  await signIn(page);
  await expect(page.getByTestId("choose-photo")).toHaveText("Subir una foto");
  await expect(page.getByTestId("avatar-argazkia")).toHaveCount(0);

  // Una foto apaisada de 900 × 600: se sube cuadrada, de 512 px y en JPEG.
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 900;
    c.height = 600;
    const g = c.getContext("2d")!;
    g.fillStyle = "#c0392b";
    g.fillRect(0, 0, 900, 600);
    g.fillStyle = "#f1c40f";
    g.beginPath();
    g.arc(450, 300, 200, 0, 2 * Math.PI);
    g.fill();
    return c.toDataURL("image/png").split(",")[1];
  });
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByTestId("choose-photo").click()]);
  await chooser.setFiles({ name: "ni.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await expect(page.getByTestId("profile-status")).toHaveText("Foto subida. Guarda el perfil para usarla.");
  expect(profiles.uploads).toEqual([{ path: "00000000-0000-4000-8000-000000000041/avatar.jpg", upsert: "true" }]);
  expect(jpegSize(profiles.photo!)).toEqual({ width: 512, height: 512 });

  await expect(page.getByTestId("avatar-argazkia")).toBeVisible();
  await expect(page.getByTestId("choose-photo")).toHaveText("Cambiar la foto");
  await page.getByTestId("name-input").fill("Ane");
  await page.getByTestId("save-profile").click();
  await expect(page.getByTestId("profile-status")).toHaveText("Guardado.");
  expect(profiles.patches).toEqual([{ display_name: "Ane", avatar: "argazkia" }]);
  const img = page.getByTestId("profile-avatar");
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((el) => (el.querySelector("img") ?? (el as HTMLImageElement)).naturalWidth)).toBe(512);
  await page.getByTestId("name-input").scrollIntoViewIfNeeded();
  await shot(page, "133-foto-perfil");

  // Borrar la foto: primero el perfil deja de usarla y después se va del bucket.
  await page.getByTestId("delete-photo").click();
  await expect(page.getByTestId("profile-status")).toHaveText("Foto borrada.");
  expect(profiles.patches.at(-1)).toEqual({ avatar: null });
  expect(profiles.photo).toBeNull();
  await expect(page.getByTestId("choose-photo")).toHaveText("Subir una foto");
  await expect(page.getByTestId("avatar-argazkia")).toHaveCount(0);

  await page.getByTestId("delete-account").click();
  await page.getByTestId("delete-yes").click();
  await expect(page).toHaveURL(/\/bienvenida$/);
  expect(profiles.removed).toEqual(["00000000-0000-4000-8000-000000000041/avatar.jpg", "00000000-0000-4000-8000-000000000041/avatar.jpg"]);
  expect(profiles.deleted).toBe(true);
  expect(profiles.deletedWithPhoto).toBe(false);
});
