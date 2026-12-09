// Lógica pura de los ejercicios del P16: banco de fichas, completar el hueco y emparejar.
// La corrección reutiliza `grade`, así que las erratas y los errores previstos funcionan igual que al escribir.
import type { Sentence, Word } from "@euskera/schema";
import { expand, grade, type Verdict } from "./grade";

/** Barajado estable: la misma semilla da el mismo orden en cada render y en los tests. Nunca deja el orden original. */
export function shuffled<T>(xs: readonly T[], seed: string): T[] {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  const next = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out.length > 1 && out.every((x, i) => x === xs[i]) ? [...out.slice(1), out[0]] : out;
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const isLower = (s: string) => s.charAt(0) !== s.charAt(0).toUpperCase();

/**
 * Fichas para traducir con el banco: las palabras de la frase y las de relleno, barajadas.
 * La primera palabra pierde la mayúscula (delataría el orden) salvo que sea un nombre propio.
 */
export function bankTiles(sentence: Sentence, to: "eu" | "es", extra: readonly string[]): string[] {
  const own =
    to === "eu"
      ? sentence.tokens.map((t, i) => (i === 0 && isLower(t.lemma) ? lowerFirst(t.t) : t.t))
      : expand(sentence.es[0])[0].split(" ");
  return shuffled([...own, ...extra], `${sentence.id}/${to}`);
}

export const gradeTiles = (sentence: Sentence, to: "eu" | "es", tiles: readonly string[]): Verdict =>
  grade(sentence, to, tiles.join(" "));

/** La frase en euskera partida alrededor del token `blank`, con la puntuación en su sitio. */
export function gap(sentence: Sentence, blank: number): { before: string; answer: string; after: string } {
  const lower = sentence.eu.toLowerCase();
  const letter = /[\p{L}\p{N}]/u;
  let cursor = 0;
  for (let i = 0; i <= blank; i++) {
    const t = sentence.tokens[i].t.toLowerCase();
    let at = lower.indexOf(t, cursor);
    while (at >= 0 && (letter.test(lower.charAt(at - 1)) || letter.test(lower.charAt(at + t.length)))) at = lower.indexOf(t, at + 1);
    if (at < 0) break;
    if (i === blank) return { before: sentence.eu.slice(0, at), answer: sentence.eu.slice(at, at + t.length), after: sentence.eu.slice(at + t.length) };
    cursor = at + t.length;
  }
  // El token no está tal cual en `eu` (no debería pasar): se recompone con los tokens.
  const ts = sentence.tokens.map((t) => t.t);
  return { before: ts.slice(0, blank).map((t) => `${t} `).join(""), answer: ts[blank], after: ts.slice(blank + 1).map((t) => ` ${t}`).join("") };
}

/** Corrige la palabra escrita en el hueco como la frase entera: así hay errata y explicación del error previsto. */
export function gradeBlank(sentence: Sentence, blank: number, typed: string): Verdict {
  const { before, after } = gap(sentence, blank);
  return grade(sentence, "eu", `${before}${typed.trim()}${after}`);
}

export type Pair = { id: string; eu: string; es: string };

/** Cada palabra con su glosa; si el ejercicio pide una forma (`inessive`…), la forma, si la palabra la tiene. */
export const matchPairs = (words: readonly Word[], form?: string): Pair[] =>
  words.map((w) => ({ id: w.id, eu: (form && w.forms[form]) || w.lemma, es: w.gloss }));

export function matchVerdict(pairs: readonly Pair[], mistakes: number): Verdict {
  if (mistakes === 0) return { kind: "correct" };
  return {
    kind: "wrong",
    why: `Has fallado ${mistakes} ${mistakes === 1 ? "pareja" : "parejas"}.`,
    best: pairs.map((p) => `${p.eu} = ${p.es}`).join(" · "),
  };
}
