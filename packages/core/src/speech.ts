// Veredicto de habla del ADR 0006: compara lo que transcribió el reconocedor con la frase y con sus errores típicos.
import type { Sentence, Word } from "@euskera/schema";
import { expand, type Verdict } from "./grade";

/** Por encima de esta CER de habla la lectura no se acepta (ADR 0006). */
export const SPEECH_THRESHOLD = 0.2;

// Otra grafía del mismo sonido, por palabra (docs/adr/evidencia/voz/grafias_equivalentes.tsv).
const EQUIVALENT: [RegExp, string][] = [[/^kuadrill/, "koadril"]];

/**
 * La CER plegada del ADR 0004 (grafías equivalentes, sin espacios ni h, b/v unificadas) con los pliegues de habla:
 * z como s y tz como ts (el acento castellano no las distingue) y una letra repetida como una, salvo rr.
 */
export function speechFold(text: string): string {
  return expand(text)[0]
    .split(" ")
    .map((w) => EQUIVALENT.reduce((acc, [pattern, form]) => acc.replace(pattern, form), w))
    .join("")
    .replaceAll("v", "b")
    .replaceAll("h", "")
    .replaceAll("tz", "ts")
    .replaceAll("z", "s")
    .replace(/([^r])\1+/g, "$1");
}

function levenshtein(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

const cer = (ref: string, hyp: string) => levenshtein(ref, hyp) / Math.max(ref.length, 1);

/** CER de habla entre una frase de referencia y una transcripción. */
export const speechCer = (ref: string, hyp: string) => cer(speechFold(ref), speechFold(hyp));

/**
 * Acepta si la transcripción queda a CER de habla ≤ 0,20 de una forma aceptada y ninguna variante con un error típico
 * (los patrones `explanations` del corrector) queda estrictamente más cerca. Un empate se acepta: ese error no se oye.
 */
export function gradeSpeech(sentence: Pick<Sentence, "eu" | "euAccepted" | "explanations">, transcript: string): Verdict {
  const best = sentence.eu;
  const heard = speechFold(transcript);
  if (heard === "") return { kind: "wrong", best };
  const targets = [sentence.eu, ...sentence.euAccepted].flatMap(expand).map(speechFold);
  const distance = Math.min(...targets.map((t) => cer(t, heard)));
  // Para la variante, la CER se mide sobre la variante: es "cuánto se parece lo oído a esa frase".
  const closest = sentence.explanations
    .flatMap((e) => expand(e.wrong).map((w) => ({ e, fold: speechFold(w) })))
    .filter((v) => !targets.includes(v.fold))
    .map((v) => ({ ...v, distance: cer(v.fold, heard) }))
    .sort((a, b) => a.distance - b.distance)[0];
  if (closest && closest.distance < distance && closest.distance <= SPEECH_THRESHOLD) {
    const { why, tag } = closest.e;
    return tag ? { kind: "wrong", why, tag, best } : { kind: "wrong", why, best };
  }
  return distance > SPEECH_THRESHOLD ? { kind: "wrong", best } : { kind: "correct" };
}

/** Decir la palabra de la imagen (`say_image`): vale el lema o la forma con artículo (`ogi`, `ogia`). */
export const gradeSaying = (word: Word, transcript: string): Verdict =>
  gradeSpeech({ eu: word.lemma, euAccepted: [word.forms.abs ?? (word.lemma.endsWith("a") ? word.lemma : `${word.lemma}a`)], explanations: [] }, transcript);
