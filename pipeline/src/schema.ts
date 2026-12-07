// Fase 1: cada archivo es un fragmento del paquete y cada carpeta de nivel es un MCER válido.
import { Cefr, Pack } from "@euskera/schema";
import { COLLECTIONS, type Corpus, type Issue, type PhaseResult, type SourceFile } from "./types";

// Un fragmento lleva cualquier subconjunto de colecciones; la versión la pone la compilación.
export const Fragment = Pack.omit({ version: true }).partial().strict();

const emptyCorpus = (level: Cefr): Corpus => ({
  level, characters: [], words: [], sentences: [], units: [], stories: [], episodes: [],
  conversations: [], calls: [], scenes: [], grammar: [], placement: [], exams: [],
});

export function checkSchema(files: SourceFile[]): PhaseResult<Corpus[]> {
  const issues: Issue[] = [];
  const corpora = new Map<Cefr, Corpus>();
  for (const { file, level, data } of files) {
    const cefr = Cefr.safeParse(level);
    if (!cefr.success) {
      issues.push({ file, path: [], message: `la carpeta de nivel «${level}» no es un nivel MCER (${Cefr.options.join(", ")})` });
      continue;
    }
    const fragment = Fragment.safeParse(data);
    if (!fragment.success) {
      for (const i of fragment.error.issues) issues.push({ file, path: i.path.map((p) => (typeof p === "symbol" ? String(p) : p)), message: i.message });
      continue;
    }
    const corpus = corpora.get(cefr.data) ?? emptyCorpus(cefr.data);
    corpora.set(cefr.data, corpus);
    for (const k of COLLECTIONS) {
      const items = fragment.data[k] ?? [];
      // El tipo del elemento depende de la colección; aquí solo se concatena.
      (corpus[k] as unknown[]).push(...items.map((value, i) => ({ value, file, path: [k, i] })));
    }
  }
  return issues.length ? { ok: false, issues } : { ok: true, value: [...corpora.values()] };
}
