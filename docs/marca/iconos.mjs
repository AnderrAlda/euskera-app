// Genera el icono, la pantalla de arranque, el favicon y la mascota de la app a partir de urrats.svg (P11).
// Rasteriza con el Chromium de Playwright, así que va dentro del cerrojo de lo pesado:
//   flock /home/ander/fabrica/pesado.lock node docs/marca/iconos.mjs
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const raiz = new URL("../../", import.meta.url);
const salida = (f) => new URL(`apps/mobile/assets/images/${f}`, raiz).pathname;
const svg = readFileSync(new URL("urrats.svg", import.meta.url), "utf8");
const papel = "#f4efe6";
const sinColina = svg.replace(/<path d="M0 200[^>]*\/>/, ""); // Pottok solo, con fondo transparente
const dataUrl = (s) => `data:image/svg+xml;base64,${Buffer.from(s).toString("base64")}`;

// fondo: color o null (transparente); escala: fracción del lado que ocupa el dibujo.
const piezas = [
  { f: "icon.png", lado: 1024, fondo: papel, dibujo: svg, escala: 1 },
  { f: "favicon.png", lado: 48, fondo: papel, dibujo: svg, escala: 1 },
  { f: "splash-icon.png", lado: 1024, fondo: null, dibujo: sinColina, escala: 1 },
  { f: "android-icon-background.png", lado: 1024, fondo: papel, dibujo: null },
  // Android recorta el icono adaptable: el dibujo va dentro de la zona segura (66 % central).
  { f: "android-icon-foreground.png", lado: 1024, fondo: null, dibujo: sinColina, escala: 0.62 },
  { f: "android-icon-monochrome.png", lado: 1024, fondo: null, dibujo: sinColina, escala: 0.62, silueta: true },
  // La mascota de la app: un medallón de papel, que se lee igual en claro y en oscuro.
  { f: "pottok.png", lado: 480, fondo: papel, dibujo: svg, escala: 1, redondo: true },
];

const navegador = await chromium.launch();
const pagina = await navegador.newPage();
for (const p of piezas) {
  await pagina.setViewportSize({ width: p.lado, height: p.lado });
  const img = p.dibujo
    ? `<img src="${dataUrl(p.dibujo)}" style="width:${p.escala * 100}%;height:${p.escala * 100}%;${p.silueta ? "filter:brightness(0) invert(1);" : ""}">`
    : "";
  await pagina.setContent(
    `<html><body style="margin:0;background:transparent">
      <div style="width:${p.lado}px;height:${p.lado}px;display:flex;align-items:center;justify-content:center;overflow:hidden;
        background:${p.fondo ?? "transparent"};${p.redondo ? "border-radius:50%;" : ""}">${img}</div></body></html>`,
  );
  await pagina.screenshot({ path: salida(p.f), omitBackground: true });
  console.log(`escrito ${p.f}`);
}
await navegador.close();
