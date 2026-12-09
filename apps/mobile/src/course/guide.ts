// Guía de la unidad (roadmap P25): lo que el alumno puede repasar antes o después de las lecciones.
// Todo sale del paquete: el texto de la guía, las frases clave, las palabras nuevas y las notas culturales.
import { shown } from "@euskera/core";
import type { CulturalNote, GrammarTag, Pack } from "@euskera/schema";

/** Nombre en castellano de cada etiqueta de gramática. */
export const GRAMMAR: Record<GrammarTag, string> = {
  ergative: "Ergativo (-k): quien hace la acción",
  absolutive: "Absolutivo",
  dative: "Dativo (-ri): a quién",
  inessive: "Inesivo (-n): dónde estás",
  allative: "Adlativo (-ra): a dónde vas",
  ablative: "Ablativo (-tik): de dónde vienes",
  genitive: "Genitivo (-ren): de quién",
  aux_nor: "Auxiliar NOR (izan)",
  aux_nor_nork: "Auxiliar NOR-NORK (edun)",
  aux_nor_nori: "Auxiliar NOR-NORI",
  aux_nor_nori_nork: "Auxiliar NOR-NORI-NORK",
  word_order_focus: "Orden de la frase y foco",
  synthetic_verbs: "Verbos sintéticos",
  relative_clauses: "Oraciones de relativo",
  subjunctive: "Subjuntivo",
};

export type Pair = { eu: string; es: string };
export type UnitGuide = {
  title: string;
  situation: string;
  body: string;
  grammar: string[];
  vocabulary: Pair[];
  keySentences: Pair[];
  notes: CulturalNote[];
};

// Una traducción sin sintaxis de patrón se muestra tal cual (con su puntuación); si la lleva, su primera forma.
const readable = (pattern: string) =>
  /[[\]{}]/.test(pattern) ? shown(pattern) : pattern.replace(/\p{L}/u, (c) => c.toUpperCase());

export function unitGuide(pack: Pack, unitId: string): UnitGuide | null {
  const unit = pack.units.find((u) => u.id === unitId);
  if (!unit) return null;
  const words = new Map(pack.words.map((w) => [w.id as string, w]));
  const sentences = new Map(pack.sentences.map((s) => [s.id as string, s]));
  const newWords = [...new Set(unit.lessons.flatMap((l) => l.newWords as string[]))];
  return {
    title: unit.title,
    situation: unit.situation,
    body: unit.guide.body,
    grammar: unit.guide.grammar.map((t) => GRAMMAR[t]),
    vocabulary: newWords.flatMap((id) => {
      const w = words.get(id);
      return w ? [{ eu: w.lemma, es: w.gloss }] : [];
    }),
    keySentences: unit.guide.keySentences.flatMap((id) => {
      const s = sentences.get(id);
      return s ? [{ eu: s.eu, es: readable(s.es[0]) }] : [];
    }),
    notes: unit.notes,
  };
}
