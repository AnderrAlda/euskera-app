// Generador de sesiones de práctica (roadmap P27): elige ejercicios ya vistos según las tarjetas de repetición
// espaciada (srs.ts). El repaso inteligente y la práctica personalizada son el mismo generador con distintos pesos.
import type { Exercise, Sentence, Unit, Word } from "@euskera/schema";
import type { LocalDay } from "./events";
import { exercisePractice, type PlannedExercise } from "./lesson";
import type { ItemKey, SrsCard } from "./srs";

/** Las preguntas de una sesión de práctica. */
export const SESSION_SIZE = 8;

export type PracticeMode = "smart" | "personal";
/** El motivo del onboarding (P21). */
export type PracticeReason = "trabajo" | "familia" | "vivir" | "identidad";

/**
 * Cuánto pesa cada señal de una tarjeta: `due`, que toque repasarla hoy (más cuanto más débil); `mistakes`, las veces
 * que se ha fallado; `weak`, lo poco asentada que está aunque no toque; `structures` multiplica las etiquetas
 * gramaticales frente a las palabras.
 */
export type PracticeWeights = { due: number; mistakes: number; weak: number; structures: number };

// Provisional: el contenido aún no dice a qué motivo sirve cada unidad, así que el motivo solo reparte el peso entre
// estructuras (auxiliares, casos: el registro del trabajo y de quien recupera la lengua) y vocabulario (la casa).
const STRUCTURES: Record<PracticeReason, number> = { trabajo: 1.5, identidad: 1.5, vivir: 1, familia: 0.5 };

export function practiceWeights(mode: PracticeMode, reason: PracticeReason = "vivir"): PracticeWeights {
  return mode === "smart"
    ? { due: 1, mistakes: 0, weak: 0, structures: 1 }
    : { due: 1, mistakes: 1, weak: 0.25, structures: STRUCTURES[reason] };
}

function itemScore(card: SrsCard, today: LocalDay, w: PracticeWeights) {
  const weakness = 1 - card.strength;
  return (card.due <= today ? w.due * (1 + weakness) : 0) + (w.mistakes * Math.min(card.lapses, 3)) / 3 + w.weak * weakness;
}

type Input = {
  units: readonly Unit[];
  sentences: ReadonlyMap<string, Sentence>;
  words: ReadonlyMap<string, Word>;
  cards: ReadonlyMap<ItemKey, SrsCard>;
  today: LocalDay;
  weights: PracticeWeights;
  keep?: (e: Exercise) => boolean; // los que la app sabe mostrar
  size?: number;
};

/**
 * Una sesión: los ejercicios de las lecciones del curso cuya frase (o palabras emparejadas) tiene tarjeta, puntuados
 * por su tarjeta más urgente; uno por frase, de mayor a menor puntuación y, a igualdad, en el orden del curso.
 * Lo que no se ha practicado nunca no entra.
 */
export function practiceSession({ units, sentences, words, cards, today, weights, keep = () => true, size = SESSION_SIZE }: Input): PlannedExercise[] {
  const seen = new Set<string>();
  const scored: { p: PlannedExercise; score: number }[] = [];
  for (const unit of units)
    for (const lesson of unit.lessons)
      lesson.exercises.forEach((exercise, index) => {
        if (!keep(exercise)) return;
        const { words: lemmas, tags, sentence } = exercisePractice(exercise, sentences, words);
        if (sentence !== null && seen.has(sentence)) return;
        const items: [ItemKey, number][] = [
          ...lemmas.map((l) => [`word:${l}`, 1] as [ItemKey, number]),
          ...tags.map((t) => [`tag:${t}`, weights.structures] as [ItemKey, number]),
        ];
        let score = 0;
        for (const [key, factor] of items) {
          const card = cards.get(key);
          if (card) score = Math.max(score, factor * itemScore(card, today, weights));
        }
        if (score <= 0) return;
        if (sentence !== null) seen.add(sentence);
        scored.push({ p: { exercise, unit: unit.id, lesson: lesson.id, index }, score });
      });
  return scored
    .sort((a, b) => b.score - a.score) // estable: a igualdad, el orden del curso
    .slice(0, size)
    .map(({ p }) => p);
}
