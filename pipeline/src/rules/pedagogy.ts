// Fase 3: reglas pedagógicas de las lecciones (palabras nuevas, duración estimada y repaso).
import type { Exercise, Lesson } from "@euskera/schema";
import type { Corpus, Issue } from "../types";
import { exerciseRefs } from "./refs";

export const MAX_NEW_WORDS = 7;
export const DURATION_SECONDS = { min: 180, max: 300 };

// Estimación en segundos del tiempo que una persona dedica a cada ejercicio, con su corrección incluida.
export const SECONDS_BY_EXERCISE: { [K in Exercise["kind"]]: (e: Extract<Exercise, { kind: K }>) => number } = {
  translate: (e) => (e.input === "type" ? 25 : 20),
  choose_translation: () => 15,
  choose_image: () => 8,
  match_pairs: () => 20,
  fill_blank: () => 15,
  complete_dialogue: () => 20,
  listen_type: () => 25,
  listen_choose: () => 15,
  speak: () => 20,
  say_image: () => 12,
  read_answer: () => 25,
};

const seconds = (e: Exercise) => (SECONDS_BY_EXERCISE[e.kind] as (e: Exercise) => number)(e);
const minutes = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export function checkPedagogy(corpus: Corpus): Issue[] {
  const issues: Issue[] = [];
  const sentences = new Map(corpus.sentences.map((l) => [l.value.id, l.value]));
  const idsByLemma = new Map<string, string[]>();
  for (const { value: w } of corpus.words) idsByLemma.set(w.lemma, [...(idsByLemma.get(w.lemma) ?? []), w.id]);

  const wordsUsedBy = (lesson: Lesson) => {
    const used = new Set<string>();
    for (const e of lesson.exercises) {
      const refs = exerciseRefs(e);
      refs.words.forEach((w) => used.add(w));
      for (const id of refs.sentences)
        for (const t of sentences.get(id)?.tokens ?? []) (idsByLemma.get(t.lemma) ?? []).forEach((w) => used.add(w));
    }
    return used;
  };

  const introduced = new Set<string>(); // palabras nuevas de lecciones anteriores del nivel, en orden de curso
  for (const unit of corpus.units) {
    unit.value.lessons.forEach((lesson, li) => {
      // Los checkpoints, repasos, maestrías y pruebas de salto evalúan: solo `lesson` enseña.
      if (lesson.kind !== "lesson") return;
      const at = [...unit.path, "lessons", li];
      const report = (sub: string[], message: string) => issues.push({ file: unit.file, path: [...at, ...sub], message });

      if (lesson.newWords.length > MAX_NEW_WORDS)
        report(["newWords"], `la lección «${lesson.id}» tiene ${lesson.newWords.length} palabras nuevas y el máximo es ${MAX_NEW_WORDS}`);

      const total = lesson.exercises.reduce((sum, e) => sum + seconds(e), 0);
      if (total < DURATION_SECONDS.min || total > DURATION_SECONDS.max)
        report(["exercises"], `la lección «${lesson.id}» dura ${minutes(total)} estimados y debe durar entre ${minutes(DURATION_SECONDS.min)} y ${minutes(DURATION_SECONDS.max)}`);

      if (introduced.size) {
        const used = wordsUsedBy(lesson);
        if (![...introduced].some((w) => used.has(w)))
          report([], `la lección «${lesson.id}» no repasa ninguna palabra de lecciones anteriores`);
      }
      lesson.newWords.forEach((w) => introduced.add(w));
    });
  }
  return issues;
}
