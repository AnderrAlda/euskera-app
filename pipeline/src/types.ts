// Formas de datos del pipeline: lo que entra (archivos), lo que circula (corpus por nivel) y lo que sale.
import type { Cefr, Pack } from "@euskera/schema";

export type Path = (string | number)[];
export type Issue = { file: string; path: Path; message: string };
export type Phase = "esquema" | "integridad" | "pedagogia" | "linguistica" | "corrector" | "compilacion";

/** Carpeta de content/ con el elenco recurrente; no es un nivel y entra en todos. */
export const CAST_DIR = "characters";

/** Carpeta de content/ con las ilustraciones (un SVG por imagen, `<id>.svg`); no es un nivel y la comparten todos. */
export const IMAGES_DIR = "images";

/** Una ilustración ya validada: su id sale del nombre del archivo. */
export type Image = { id: string; file: string; svg: string };

/** Un YAML ya leído (o un SVG de IMAGES_DIR, con el texto en `data`). `level` es el nombre de la carpeta de primer nivel tal como está escrito (un MCER o CAST_DIR). */
export type SourceFile = { file: string; level: string; data: unknown };

export const COLLECTIONS = [
  "characters", "words", "sentences", "units", "stories", "episodes",
  "conversations", "calls", "scenes", "grammar", "placement", "exams",
] as const;
export type Collection = (typeof COLLECTIONS)[number];

/** Un elemento con el archivo y la ruta donde vive, para señalarlo en los errores. */
export type Located<T> = { value: T; file: string; path: Path };

export type Corpus = { level: Cefr; images: ReadonlyMap<string, Image> } & { [K in Collection]: Located<Pack[K][number]>[] };

export type BuildResult =
  | { ok: true; packs: { level: Cefr; version: string; pack: Pack }[] }
  | { ok: false; phase: Phase; issues: Issue[] };

/** Resultado de una fase: su salida o todos sus errores. */
export type PhaseResult<T> = { ok: true; value: T } | { ok: false; issues: Issue[] };
