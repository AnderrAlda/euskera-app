// Qué frases y palabras referencia cada tipo de ejercicio, para las reglas que miran el contenido enseñado.
import type { Exercise, SentenceId, WordId } from "@euskera/schema";

export type Refs = { sentences: SentenceId[]; words: WordId[] };

const sentence = (e: { sentence: SentenceId }): Refs => ({ sentences: [e.sentence], words: [] });

// Una entrada por tipo de ejercicio: un tipo nuevo en el esquema no compila hasta que se añade aquí.
const refsByKind: { [K in Exercise["kind"]]: (e: Extract<Exercise, { kind: K }>) => Refs } = {
  translate: sentence,
  choose_translation: sentence,
  choose_image: (e) => ({ sentences: [], words: [e.word, ...e.options] }),
  match_pairs: (e) => ({ sentences: [], words: e.words }),
  fill_blank: sentence,
  complete_dialogue: (e) => ({ sentences: e.turns, words: [] }),
  listen_type: sentence,
  listen_choose: sentence,
  speak: sentence,
  say_image: (e) => ({ sentences: [], words: [e.word] }),
  read_answer: () => ({ sentences: [], words: [] }),
};

export function exerciseRefs(e: Exercise): Refs {
  return (refsByKind[e.kind] as (e: Exercise) => Refs)(e);
}
