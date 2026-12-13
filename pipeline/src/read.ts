// Frontera con el disco: recorre content/ y convierte cada YAML en un SourceFile.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { parse } from "yaml";
import { IMAGES_DIR, type Issue, type SourceFile } from "./types";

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

function walk(dir: string, wanted: (name: string) => boolean): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name), wanted) : wanted(e.name) ? [join(dir, e.name)] : []));
}

/**
 * Lee `<root>/content/<nivel>/**\/*.yaml`, `content/characters/` (el elenco, con `level` = "characters")
 * `content/rules/**\/*.yaml` y todo lo que hay en `content/images/` (el texto tal cual; la fase de esquema
 * exige que sea un SVG) en orden de ruta. Lo que cuelga directo de content/ se ignora.
 */
export function readContent(root: string): ReadResult {
  const content = join(root, "content");
  const result: ReadResult = { files: [], rules: [], issues: [] };
  const dirs = readdirSync(content, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
  for (const dir of dirs) {
    if (dir === IMAGES_DIR) {
      // Plana: el id es el nombre del archivo, y dos subcarpetas podrían repetirlo.
      for (const e of readdirSync(join(content, dir), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
        const file = relative(root, join(content, dir, e.name));
        if (e.isDirectory()) result.issues.push({ file, path: [], message: "content/images no admite subcarpetas" });
        else if (!e.name.startsWith(".")) result.files.push({ file, level: dir, data: readFileSync(join(root, file), "utf8") });
      }
      continue;
    }
    for (const path of walk(join(content, dir), isYaml)) {
      const parsed = parseSource(relative(root, path), dir, readFileSync(path, "utf8"));
      if (!("data" in parsed)) result.issues.push(parsed);
      else (dir === RULES_DIR ? result.rules : result.files).push(parsed);
    }
  }
  return result;
}
