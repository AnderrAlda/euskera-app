// Orquestador puro: ejecuta las fases en orden y se para en la primera que falla, con todos sus errores.
import { checkCorrector } from "./corrector";
import { compile } from "./compile";
import { checkLevel } from "./integrity";
import { checkPedagogy } from "./rules/pedagogy";
import { checkSchema } from "./schema";
import type { BuildResult, Issue, Phase, SourceFile } from "./types";

const fail = (phase: Phase, issues: Issue[]): BuildResult => ({ ok: false, phase, issues });

export function build(files: SourceFile[]): BuildResult {
  const schema = checkSchema(files);
  if (!schema.ok) return fail("esquema", schema.issues);
  const corpora = schema.value;

  const integrity = corpora.flatMap(checkLevel);
  if (integrity.length) return fail("integridad", integrity);

  const pedagogy = corpora.flatMap(checkPedagogy);
  if (pedagogy.length) return fail("pedagogia", pedagogy);

  const corrector = corpora.flatMap(checkCorrector);
  if (corrector.length) return fail("corrector", corrector);

  const compiled = corpora.map(compile);
  const errors = compiled.flatMap((r) => (r.ok ? [] : r.issues));
  if (errors.length) return fail("compilacion", errors);
  return { ok: true, packs: compiled.flatMap((r) => (r.ok ? [r.value] : [])) };
}
