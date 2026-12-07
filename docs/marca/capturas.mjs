// Capturas de /muestra con los tokens de cada propuesta de propuestas.json, sacadas de la app real.
// Por cada propuesta: escribe sus colores en tokens.ts y sus nombres en nombres.ts, pasa el test de contraste,
// exporta la app a web y fotografía /muestra en claro y en oscuro. Al final devuelve los dos archivos a HEAD.
// La tipografía no está en la app (llega en P11): se inyecta desde Google Fonts solo para la captura.
// Pesado: exporta la app y lanza Chromium una vez por propuesta.
import { execFileSync, spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { setTimeout as esperar } from "node:timers/promises";
import { chromium, devices } from "@playwright/test";

const raiz = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
const ui = `${raiz}/apps/mobile/src/ui`;
const tokens = `${ui}/tokens.ts`;
const nombres = `${ui}/nombres.ts`;
const dist = `${raiz}/.verify/marca-dist`;
const salida = `${raiz}/docs/marca/capturas`;
const propuestas = JSON.parse(readFileSync(`${raiz}/docs/marca/propuestas.json`, "utf8"));
const puerto = 8766;

function sustituir(archivo, inicio, valor) {
  const texto = readFileSync(archivo, "utf8");
  const patron = new RegExp(`(${inicio} = )\\{[\\s\\S]*?\\n\\}`);
  if (!patron.test(texto)) throw new Error(`no encuentro "${inicio}" en ${archivo}`);
  writeFileSync(archivo, texto.replace(patron, `$1${JSON.stringify(valor, null, 2)}`));
}

const ejecutar = (cmd, args, cwd = raiz) => execFileSync(cmd, args, { cwd, stdio: "inherit" });

async function fotografiar(p) {
  const servidor = spawn("node", [`${raiz}/e2e/web/serve.mjs`, String(puerto)], { env: { ...process.env, DIST: dist }, stdio: "ignore" });
  const navegador = await chromium.launch();
  try {
    await esperar(500);
    const css = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(p.tipografia.familia)}:wght@400;600;700&display=block`;
    const pagina = await navegador.newPage({ ...devices["iPhone 15"], deviceScaleFactor: 2 });
    await pagina.goto(`http://127.0.0.1:${puerto}/muestra`, { waitUntil: "networkidle" });
    await pagina.addStyleTag({ url: css });
    await pagina.addStyleTag({ content: `* { font-family: "${p.tipografia.familia}", system-ui, sans-serif !important; }` });
    await pagina.evaluate(() => document.fonts.ready);
    const cargada = await pagina.evaluate((f) => document.fonts.check(`16px "${f}"`), p.tipografia.familia);
    if (!cargada) throw new Error(`${p.id}: no se cargó ${p.tipografia.familia}`);
    await pagina.getByText(p.nombres.liga).waitFor();
    // /muestra es un ScrollView: el contenido vive en un div con scroll propio, no en el documento.
    const alto = await pagina.evaluate(() => Math.max(...[...document.querySelectorAll("div")].map((d) => d.scrollHeight)));
    await pagina.setViewportSize({ width: 393, height: alto });
    // La exportación estática pinta en claro y solo reacciona al cambio de esquema, por eso se cambia tras cargar.
    for (const [esquema, sufijo] of [["light", "claro"], ["dark", "oscuro"]]) {
      await pagina.emulateMedia({ colorScheme: esquema });
      await esperar(300);
      await pagina.screenshot({ path: `${salida}/${p.id}-${sufijo}.png` });
    }
  } finally {
    await navegador.close();
    servidor.kill();
  }
}

try {
  for (const p of propuestas) {
    console.log(`== ${p.nombre}`);
    sustituir(tokens, "export const colors: Record<Scheme, Palette>", p.colors);
    sustituir(nombres, "export const nombres", p.nombres);
    ejecutar("npx", ["vitest", "run", "src/ui/tokens.test.ts"], `${raiz}/apps/mobile`);
    ejecutar("npx", ["expo", "export", "--platform", "web", "--output-dir", dist, "--clear"], `${raiz}/apps/mobile`);
    await fotografiar(p);
  }
} finally {
  ejecutar("git", ["checkout", "--", tokens, nombres]);
}
