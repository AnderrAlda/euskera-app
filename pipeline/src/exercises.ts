// Deriva los ejercicios de cada lección a partir de sus frases y palabras aprobadas (ADR 0003: lo derivado
// no se escribe). Al ser código, los ejercicios no necesitan revisión de modelos: solo heredan la de sus ítems.
import type { Exercise, Lesson, Sentence, Word } from "@euskera/schema";
import type { Shell } from "./unit.ts";

// Segundos estimados por tipo de ejercicio, para la regla de duración de 3 a 5 minutos.
const SECONDS: Partial<Record<Exercise["kind"], number>> = { translate: 22, listen_type: 20, choose_translation: 12, match_pairs: 30 };
export const seconds = (exs: Exercise[]) => exs.reduce((t, e) => t + (SECONDS[e.kind] ?? 20), 0);

export function deriveLesson(shell: Shell, index: number, words: Map<string, Word>, sentences: Map<string, Sentence>): Lesson {
  const l = shell.lessons[index]!;
  const sents = l.sentences.flatMap((id) => sentences.get(id) ?? []);
  const news = l.newWords.filter((w) => words.has(w)) as Lesson["newWords"];
  // Distractores de lecciones ya vistas: no adelantan vocabulario.
  const others = shell.lessons.slice(0, index).flatMap((p) => p.sentences).flatMap((id) => sentences.get(id) ?? []);
  const exercises: Exercise[] = [];
  if (news.length >= 3) exercises.push({ kind: "match_pairs", words: news.slice(0, 6) as Lesson["newWords"] });
  sents.forEach((s, i) => {
    const wrong = [...others, ...sents.filter((x) => x.id !== s.id)].slice(i % 3, (i % 3) + 2);
    const kinds: Exercise[] = [
      { kind: "translate", sentence: s.id, to: "es", input: "type", extraTiles: [] },
      { kind: "translate", sentence: s.id, to: "eu", input: "bank", extraTiles: wrong.flatMap((w) => w.tokens.map((t) => t.t)).slice(0, 2) },
      { kind: "listen_type", sentence: s.id },
      { kind: "choose_translation", sentence: s.id, to: "es", options: [{ text: s.es[0]!, correct: true }, ...wrong.map((w) => ({ text: w.es[0]!, correct: false }))] },
    ];
    exercises.push(...[0, 1, 2].map((k) => kinds[(i + k) % kinds.length]!));
  });
  return { id: l.id, kind: "lesson", newWords: news, exercises };
}
