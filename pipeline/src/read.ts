// Frontera con el disco: recorre content/ y convierte cada YAML en un SourceFile.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { parse } from "yaml";
import type { Issue, SourceFile } from "./types";

export type ReadResult = { files: SourceFile[]; rules: SourceFile[]; issues: Issue[] };

/** Carpeta de content/ con las reglas del validador; no es un nivel. */
export const RULES_DIR = "rules";

/** Parsea un YAML. Un error de sintaxis es un error de la fase de esquema. */
export function parseSource(file: string, level: string, text: string): SourceFile | Issue {
  try {
    return { file, level, data: parse(text) ?? {} };
  } catch (e) {
    return { file, path: [], message: `YAML mal formado: ${e instanceof Error ? e.message : String(e)}` };
  }
}

const isYaml = (name: string) => /\.ya?ml$/.test(name);

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : isYaml(e.name) ? [join(dir, e.name)] : []));
}

/**
 * Lee `<root>/content/<nivel>/**\/*.yaml`, `content/characters/` (el elenco, con `level` = "characters")
 * y `content/rules/**\/*.yaml` en orden de ruta. Lo que cuelga directo de content/ se ignora.
 */
export function readContent(root: string): ReadResult {
  const content = join(root, "content");
  const result: ReadResult = { files: [], rules: [], issues: [] };
  const dirs = readdirSync(content, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
  for (const dir of dirs) {
    for (const path of walk(join(content, dir))) {
      const parsed = parseSource(relative(root, path), dir, readFileSync(path, "utf8"));
      if (!("data" in parsed)) result.issues.push(parsed);
      else (dir === RULES_DIR ? result.rules : result.files).push(parsed);
    }
  }
  return result;
}
