// Frontera con el disco: lee content/, compila y escribe dist/. Sale con 1 si una fase falla.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "./build";
import { readContent } from "./read";
import { loadSpeller } from "./speller";
import type { Issue, Phase } from "./types";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function fail(phase: Phase, issues: Issue[]): never {
  console.error(`content:build: falla la fase ${phase}`);
  for (const i of issues) console.error(`${[i.file, ...(i.path.length ? [i.path.join(".")] : [])].join(" ")}: ${i.message}`);
  process.exit(1);
}

const read = readContent(root);
if (read.issues.length) fail("esquema", read.issues);

const result = build(read.files, { spell: await loadSpeller(), rules: read.rules });
if (!result.ok) fail(result.phase, result.issues);
if (result.packs.length === 0) {
  console.error("content:build: no hay ningún nivel en content/ (se espera content/<A1|A2|B1|B2>/...)");
  process.exit(1);
}

// dist/ se rehace entero para que no queden paquetes de versiones antiguas.
const dist = join(root, "dist");
rmSync(dist, { recursive: true, force: true });
const manifest: Record<string, { version: string; file: string }> = {};
for (const { level, version, pack } of result.packs) {
  const file = `${level}/${version}.json`;
  mkdirSync(join(dist, level), { recursive: true });
  writeFileSync(join(dist, file), JSON.stringify(pack, null, 2) + "\n");
  manifest[level] = { version, file };
  console.log(`content:build: ${level} ${version} (${pack.sentences.length} frases, ${pack.units.length} unidades) -> dist/${file}`);
}
writeFileSync(join(dist, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");

// La app lleva A1 dentro del binario para que la primera lección funcione sin red (ARCHITECTURE, publicación).
// La CI comprueba que esta copia coincide con el contenido: si cambia content/, hay que volver a compilar.
const bundled = join(root, "apps/mobile/src/course/packs");
for (const { level, pack } of result.packs.filter((p) => p.level === "A1")) {
  mkdirSync(bundled, { recursive: true });
  writeFileSync(join(bundled, `${level}.json`), JSON.stringify(pack, null, 2) + "\n");
  console.log(`content:build: ${level} incluido en la app -> apps/mobile/src/course/packs/${level}.json`);
}
