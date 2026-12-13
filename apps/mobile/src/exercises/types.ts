import type { Verdict } from "@euskera/core";
import type { Character, Exercise, Sentence, Word } from "@euskera/schema";

export type ExerciseProps<K extends Exercise["kind"]> = {
  exercise: Extract<Exercise, { kind: K }>;
  sentences: ReadonlyMap<string, Sentence>;
  words: ReadonlyMap<string, Word>;
  characters: ReadonlyMap<string, Character>;
  /** Ilustraciones del paquete: id de imagen → SVG. */
  images: ReadonlyMap<string, string>;
  /** Ya respondido: el ejercicio se queda a la vista, pero no admite otra respuesta. */
  locked: boolean;
  onAnswer: (verdict: Verdict) => void;
};
