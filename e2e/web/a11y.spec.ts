// Auditoría de accesibilidad (P81): cada pantalla pasa axe-core (WCAG 2.2 A/AA) en claro y en oscuro, no se
// desborda en horizontal con la letra al 200 % y se abre con movimiento reducido. Deja una captura por pantalla
// y modo en $OUT/a11y-<pantalla>-<modo>.png. VoiceOver y TalkBack los comprueba el operador en el dispositivo.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { skipOnboarding } from "./onboarded";

const SCREENS: [name: string, path: string][] = [
  ["bienvenida", "/bienvenida"],
  ["camino", "/"],
  ["misiones", "/misiones"],
  ["perfil", "/perfil"],
  ["practica", "/practica"],
  ["tienda", "/tienda"],
  ["leccion", "/leccion/u_a1_01/l1"],
  ["guia", "/guia/u_a1_02"],
  ["practica-smart", "/practica/smart"],
  ["ajustes", "/ajustes"],
  ["cuenta", "/cuenta"],
  ["privacidad", "/privacidad"],
  ["premium", "/premium"],
  ["ayuda", "/ayuda"],
  ["racha", "/racha"],
  ["liga", "/liga"],
  ["amigos", "/amigos"],
  ["amigo", "/amigo?c=nada"],
  ["avatar", "/avatar"],
  ["palabras", "/palabras"],
  ["tarjetas", "/tarjetas"],
  ["nivel", "/nivel"],
  ["proba", "/proba"],
  ["medir", "/medir"],
  ["historia", "/historia?h=st_txokoa"],
  ["episodio", "/episodio?e=ep_auzoko_irratia"],
  ["conversacion", "/conversacion?c=c_txokoa"],
  ["escena", "/escena?s=sc_azoka"],
  ["examen", "/examen?e=ex_a1_1"],
  ["duelo", "/duelo?d=nada"],
  ["lasterketa", "/lasterketa"],
  ["compartir", "/compartir?k=racha"],
  ["muestra", "/muestra"],
];

const shot = (page: Page, name: string) => page.screenshot({ path: `${process.env.OUT}/a11y-${name}.png` });

async function open(page: Page, path: string) {
  await page.goto(path, { waitUntil: "networkidle" });
  // Se audita la pantalla pedida, no una a la que redirija.
  await expect(page).toHaveURL((url) => url.pathname === new URL(path, url).pathname);
  await expect(page).toHaveTitle(/Urrats/);
  await page.waitForTimeout(300);
}

/** Textos que se salen por la derecha de la ventana (RN-web recorta dentro de contenedores: el documento no lo ve). */
const cutTexts = (page: Page) =>
  page.evaluate(() => {
    const scrollsX = (el: Element | null): boolean => {
      for (; el; el = el.parentElement) if (/auto|scroll/.test(getComputedStyle(el).overflowX)) return true;
      return false;
    };
    return [...document.querySelectorAll('[dir="auto"]')]
      .filter((el) => el.textContent && el.getBoundingClientRect().width > 0)
      .filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1 && !scrollsX(el.parentElement))
      .map((el) => el.textContent!.slice(0, 40));
  });

async function audit(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  return violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`);
}

for (const [name, path] of SCREENS) {
  test(`a11y · ${name}`, async ({ page }) => {
    if (name !== "bienvenida") await skipOnboarding(page);
    await open(page, path);
    const claro = await audit(page);
    await shot(page, `${name}-claro`);

    await page.emulateMedia({ colorScheme: "dark" });
    await page.waitForTimeout(200);
    const oscuro = await audit(page);
    await shot(page, `${name}-oscuro`);
    await page.emulateMedia({ colorScheme: "light" });

    await page.evaluate(() => { document.documentElement.style.zoom = "2"; });
    await page.waitForTimeout(200);
    const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const cortados = await cutTexts(page);
    await shot(page, `${name}-letra200`);

    expect({ claro, oscuro, desborde, cortados }).toEqual({ claro: [], oscuro: [], desborde: 0, cortados: [] });
  });
}

test.describe("con movimiento reducido", () => {
  test.use({ reducedMotion: "reduce" });

  test("a11y · todas las pantallas se abren", async ({ page }) => {
    test.setTimeout(SCREENS.length * 5_000);
    await skipOnboarding(page);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    for (const [name, path] of SCREENS) {
      if (name === "bienvenida") continue;
      await open(page, path);
      await shot(page, `${name}-sin-movimiento`);
    }
    expect(errors).toEqual([]);
  });
});
