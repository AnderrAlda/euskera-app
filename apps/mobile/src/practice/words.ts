// La lista de palabras y las tarjetas de repaso (P29). Puro: entra el paquete, las tarjetas de repetición espaciada
// (las palabras van por lema, ADR 0005), el día local y qué frases tienen clip.
import type { ItemKey, LocalDay, SrsCard } from "@euskera/core";
import type { Pack } from "@euskera/schema";

export type LearnedWord = {
  id: string;
  lemma: string;
  gloss: string;
  image?: string;
  /** Las formas que más salen en las frases del curso (etxean, etxera), hasta tres. */
  forms: string[];
  strength: number;
  due: LocalDay;
  /** La frase más corta con clip que la usa: su audio de contexto. */
  example: string | null;
};

const MAX_FORMS = 3;
const bare = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** Las palabras del léxico que ya tienen tarjeta, de la más débil a la más fuerte y, a igualdad, por orden alfabético. */
export function learnedWords(
  pack: Pick<Pack, "words" | "sentences">,
  cards: ReadonlyMap<ItemKey, SrsCard>,
  hasClip: (sentenceId: string) => boolean,
): LearnedWord[] {
  const list: LearnedWord[] = [];
  for (const w of pack.words) {
    const card = cards.get(`word:${w.lemma}`);
    if (!card) continue;
    const counts = new Map<string, number>();
    let example: { id: string; length: number } | null = null;
    for (const s of pack.sentences) {
      const uses = s.tokens.filter((t) => t.lemma === w.lemma);
      if (uses.length === 0) continue;
      for (const t of uses) {
        const form = bare(t.t);
        if (form) counts.set(form, (counts.get(form) ?? 0) + 1);
      }
      if (hasClip(s.id) && (!example || s.eu.length < example.length)) example = { id: s.id, length: s.eu.length };
    }
    // Map conserva el orden de aparición: a igual número de usos, la que sale antes en el curso.
    const used = [...counts].sort((a, b) => b[1] - a[1]).map(([form]) => form);
    const forms = [...new Set([...used, ...Object.values(w.forms).map(bare)])].slice(0, MAX_FORMS);
    list.push({
      id: w.id, lemma: w.lemma, gloss: w.gloss, image: w.image, forms,
      strength: card.strength, due: card.due, example: example?.id ?? null,
    });
  }
  return list.sort((a, b) => a.strength - b.strength || a.lemma.localeCompare(b.lemma, "eu"));
}

export const CARD_ROUND = 6;
const OPTIONS = 3;

export type ReviewCard = { word: LearnedWord; options: string[]; correct: number };

/**
 * Una ronda de tarjetas: primero las palabras que toca repasar hoy y luego las más débiles. Cada tarjeta pide el
 * significado entre tres: el suyo y los de las palabras que la siguen en el léxico, con la correcta en un sitio distinto
 * en cada tarjeta. Determinista, para que la ronda no cambie al volver a pintar.
 */
export function cardRound(
  learned: readonly LearnedWord[],
  lexicon: Pick<Pack, "words">["words"],
  today: LocalDay,
  size = CARD_ROUND,
): ReviewCard[] {
  const glosses = [...new Set(lexicon.map((w) => w.gloss))];
  if (glosses.length < OPTIONS) return [];
  const picked = [...learned]
    .map((word, order) => ({ word, order, due: word.due <= today }))
    .sort((a, b) => Number(b.due) - Number(a.due) || a.order - b.order)
    .slice(0, size)
    .map(({ word }) => word);
  return picked.map((word, i) => {
    const start = glosses.indexOf(word.gloss);
    const others = [...glosses.slice(start + 1), ...glosses.slice(0, Math.max(start, 0))].filter((g) => g !== word.gloss);
    const distractors = others.slice(0, OPTIONS - 1);
    const correct = i % OPTIONS;
    const options = [...distractors];
    options.splice(correct, 0, word.gloss);
    return { word, options, correct };
  });
}
