// Carga una unidad de content/ y la parte en ítems: palabras, frases y textos (guía y notas).
// Cada ítem se valida por separado, así un ítem roto no impide revisar los demás.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { CulturalNote, LessonSource, Sentence, UnitSource, Word } from "@euskera/schema";
import { parse, stringify } from "yaml";
import { z } from "zod";

export type ItemKind = "word" | "sentence" | "text";
export type Item = { kind: ItemKind; id: string; raw: unknown; hash: string };

// Lo que no son ítems: identidad de la unidad, guía y lecciones. Es un borrador: tras un descarte una lección puede
// quedarse corta; eso lo informan las reglas de lección (checkLessons), no impide cargar la unidad.
const DraftLesson = LessonSource.extend({ newWords: z.array(z.string()), sentences: z.array(z.string()) });
const Shell = UnitSource.omit({ words: true, sentences: true, notes: true, lessons: true }).extend({
  words: z.array(z.unknown()), sentences: z.array(z.unknown()), notes: z.array(z.unknown()).default([]), lessons: z.array(DraftLesson),
});
export type Shell = z.infer<typeof Shell>;

export const hashOf = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 16);

export function loadUnit(path: string): { shell: Shell; items: Item[] } {
  const shell = Shell.parse(parse(readFileSync(path, "utf8")));
  const idOf = (raw: unknown, i: number) => String((raw as { id?: unknown })?.id ?? `#${i}`);
  const items: Item[] = [
    ...shell.words.map((raw, i) => ({ kind: "word" as const, id: idOf(raw, i), raw })),
    ...shell.sentences.map((raw, i) => ({ kind: "sentence" as const, id: idOf(raw, i), raw })),
    { kind: "text" as const, id: "guide", raw: shell.guide.body },
    ...shell.notes.map((raw, i) => ({ kind: "text" as const, id: idOf(raw, i), raw })),
  ].map((it) => ({ ...it, hash: hashOf([it.kind, it.raw]) }));
  return { shell, items };
}

export function saveUnit(path: string, shell: Shell) {
  writeFileSync(path, stringify(shell, { lineWidth: 0 }));
}

// Esquema por ítem. La guía es texto libre; las notas tienen su forma.
export function parseItem(it: Item) {
  if (it.kind === "word") return Word.safeParse(it.raw);
  if (it.kind === "sentence") return Sentence.safeParse(it.raw);
  return it.id === "guide" ? z.string().min(40).safeParse(it.raw) : CulturalNote.safeParse(it.raw);
}

