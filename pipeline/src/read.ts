// Frontera con el disco: recorre content/ y convierte cada YAML en un SourceFile.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { parse } from "yaml";
import type { Issue, SourceFile } from "./types";

export type ReadResult = { files: SourceFile[]; issues: Issue[] };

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

/** Lee `<root>/content/<nivel>/**\/*.yaml` en orden de ruta. Lo que cuelga directo de content/ se ignora. */
export function readContent(root: string): ReadResult {
  const content = join(root, "content");
  const files: SourceFile[] = [];
  const issues: Issue[] = [];
  const levels = readdirSync(content, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
  for (const level of levels) {
    for (const path of walk(join(content, level))) {
      const parsed = parseSource(relative(root, path), level, readFileSync(path, "utf8"));
      if ("data" in parsed) files.push(parsed);
      else issues.push(parsed);
    }
  }
  return { files, issues };
}
