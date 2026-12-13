// Fase 1: cada archivo es un fragmento del paquete y cada carpeta de nivel es un MCER válido.
// El elenco (content/characters/) y las ilustraciones (content/images/) no son niveles: entran en el corpus de todos.
import { Cefr, Pack } from "@euskera/schema";
import { checkSvg } from "./images";
import { CAST_DIR, COLLECTIONS, IMAGES_DIR, type Corpus, type Image, type Issue, type Located, type PhaseResult, type SourceFile } from "./types";

// Un fragmento lleva cualquier subconjunto de colecciones; la versión y las imágenes las pone la compilación.
export const Fragment = Pack.omit({ version: true, images: true }).partial().strict();
const CastFragment = Pack.pick({ characters: true }).strict();

const zodIssues = (file: string, error: { issues: { path: PropertyKey[]; message: string }[] }): Issue[] =>
  error.issues.map((i) => ({ file, path: i.path.map((p) => (typeof p === "symbol" ? String(p) : p)), message: i.message }));

const emptyCorpus = (level: Cefr, images: ReadonlyMap<string, Image>): Corpus => ({
  level, images, characters: [], words: [], sentences: [], units: [], stories: [], episodes: [],
  conversations: [], calls: [], scenes: [], grammar: [], placement: [], exams: [],
});

export function checkSchema(files: SourceFile[]): PhaseResult<Corpus[]> {
  const issues: Issue[] = [];
  const corpora = new Map<Cefr, Corpus>();
  const cast: Located<Pack["characters"][number]>[] = [];
  const images = new Map<string, Image>();
  for (const { file, level, data } of files) {
    if (level === IMAGES_DIR) {
      const image = checkSvg(file, String(data));
      if (Array.isArray(image)) issues.push(...image);
      else images.set(image.id, image);
      continue;
    }
    if (level === CAST_DIR) {
      const parsed = CastFragment.safeParse(data);
      if (parsed.success) cast.push(...parsed.data.characters.map((value, i) => ({ value, file, path: ["characters", i] })));
      else issues.push(...zodIssues(file, parsed.error));
      continue;
    }
    const cefr = Cefr.safeParse(level);
    if (!cefr.success) {
      issues.push({ file, path: [], message: `la carpeta de nivel «${level}» no es un nivel MCER (${Cefr.options.join(", ")})` });
      continue;
    }
    const fragment = Fragment.safeParse(data);
    if (!fragment.success) {
      issues.push(...zodIssues(file, fragment.error));
      continue;
    }
    const corpus = corpora.get(cefr.data) ?? emptyCorpus(cefr.data, images);
    corpora.set(cefr.data, corpus);
    for (const k of COLLECTIONS) {
      const items = fragment.data[k] ?? [];
      // El tipo del elemento depende de la colección; aquí solo se concatena.
      (corpus[k] as unknown[]).push(...items.map((value, i) => ({ value, file, path: [k, i] })));
    }
  }
  // Un id repetido en el elenco se señala aquí, una vez, y no en cada nivel.
  const seen = new Set<string>();
  for (const { value, file, path } of cast) {
    if (seen.has(value.id)) issues.push({ file, path: [...path, "id"], message: `el personaje «${value.id}» está repetido en el elenco` });
    seen.add(value.id);
  }
  if (issues.length) return { ok: false, issues };
  // El elenco va delante: si un nivel repite un personaje, la repetición es la del nivel.
  for (const corpus of corpora.values()) corpus.characters.unshift(...cast);
  return { ok: true, value: [...corpora.values()] };
}
