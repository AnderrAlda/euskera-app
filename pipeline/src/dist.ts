// Lo que comparten content:build y content:audio: compilar content/ (o salir con 1) y escribir dist/.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Pack } from "@euskera/schema";
import { build } from "./build";
import { readContent } from "./read";
import { loadSpeller } from "./speller";
import type { Issue, Phase } from "./types";

export const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export type BuiltPack = { level: string; version: string; pack: Pack };

function fail(phase: Phase, issues: Issue[]): never {
  console.error(`content: falla la fase ${phase}`);
  for (const i of issues) console.error(`${[i.file, ...(i.path.length ? [i.path.join(".")] : [])].join(" ")}: ${i.message}`);
  process.exit(1);
}

export async function buildPacks(): Promise<BuiltPack[]> {
  const read = readContent(root);
  if (read.issues.length) fail("esquema", read.issues);
  const result = build(read.files, { spell: await loadSpeller(), rules: read.rules });
  if (!result.ok) fail(result.phase, result.issues);
  if (result.packs.length === 0) {
    console.error("content: no hay ningún nivel en content/ (se espera content/<A1|A2|B1|B2>/...)");
    process.exit(1);
  }
  return result.packs;
}

/** dist/ se rehace entero para que no queden paquetes de versiones antiguas. */
export function writeDist(packs: BuiltPack[]): string {
  const dist = join(root, "dist");
  rmSync(dist, { recursive: true, force: true });
  const manifest: Record<string, { version: string; file: string }> = {};
  for (const { level, version, pack } of packs) {
    const file = `${level}/${version}.json`;
    mkdirSync(join(dist, level), { recursive: true });
    writeFileSync(join(dist, file), JSON.stringify(pack, null, 2) + "\n");
    manifest[level] = { version, file };
    console.log(`content: ${level} ${version} (${pack.sentences.length} frases, ${pack.units.length} unidades${pack.audio ? `, ${Object.keys(pack.audio.clips).length} clips` : ""}) -> dist/${file}`);
  }
  writeFileSync(join(dist, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  return dist;
}
