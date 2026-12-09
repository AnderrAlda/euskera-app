// Corrector del ADR 0003: expande los patrones de respuesta y distingue correcto, errata y error.
import type { GrammarTag, Sentence } from "@euskera/schema";

export type Verdict =
  // `other`: la forma principal, cuando la respuesta es otra forma correcta de decirlo.
  | { kind: "correct"; other?: string }
  | { kind: "typo"; expected: string; got: string }
  // `tag`: la etiqueta del error previsto que explica `why`; la revisión agrupa los fallos por ella.
  | { kind: "wrong"; why?: string; tag?: GrammarTag; best: string };

const normalize = (s: string) =>
  s.normalize("NFC").toLowerCase().replace(/[¿?¡!.,;:"«»()]/g, " ").replace(/\s+/g, " ").trim();

const permutations = <T>(xs: T[]): T[][] =>
  xs.length <= 1
    ? [xs]
    : xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]));

// [a|b] alternativas ([a|] opcional), {x / y} cualquier orden. Devuelve todas las cadenas normalizadas.
export function expand(pattern: string): string[] {
  const alternatives = pattern.match(/\[([^[\]]*)\]/);
  if (alternatives) return alternatives[1].split("|").flatMap((a) => expand(pattern.replace(alternatives[0], () => a)));
  const unordered = pattern.match(/\{([^{}]*)\}/);
  if (unordered) {
    const chunks = unordered[1].split("/").map((c) => c.trim());
    return permutations(chunks).flatMap((p) => expand(pattern.replace(unordered[0], () => p.join(" "))));
  }
  return [normalize(pattern)];
}

// Distancia de Damerau (alineamiento óptimo de cadenas): la trasposición cuenta 1.
function damerau(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
}

export function grade(sentence: Sentence, to: "eu" | "es", answer: string): Verdict {
  const got = normalize(answer);
  const accepted = to === "eu" ? [sentence.eu, ...sentence.euAccepted].flatMap(expand) : sentence.es.flatMap(expand);
  const best = to === "eu" ? sentence.eu : expand(sentence.es[0])[0];
  if (accepted.includes(got))
    return expand(to === "eu" ? sentence.eu : sentence.es[0]).includes(got) ? { kind: "correct" } : { kind: "correct", other: best };
  // Una respuesta incorrecta prevista por el autor es un error aunque quede a distancia de errata.
  const explained = sentence.explanations.find((e) => expand(e.wrong).includes(got));
  if (explained) return explained.tag ? { kind: "wrong", why: explained.why, tag: explained.tag, best } : { kind: "wrong", why: explained.why, best };
  if (got === "") return { kind: "wrong", best };

  const tokenByForm = new Map(sentence.tokens.map((t) => [normalize(t.t), t]));
  const gotWords = got.split(" ");
  for (const expected of accepted) {
    const wantWords = expected.split(" ");
    if (wantWords.length !== gotWords.length) continue;
    const diffs = wantWords.flatMap((w, i) => (w === gotWords[i] ? [] : [[w, gotWords[i]] as const]));
    if (diffs.length !== 1) continue;
    const [want, have] = diffs[0];
    if (damerau(want, have) > (want.length > 6 ? 2 : 1)) continue;
    const token = to === "eu" ? tokenByForm.get(want) : undefined;
    // Cambiar el auxiliar o el sufijo marcado del token es gramática, no una errata.
    if (token?.tags.some((t) => t.startsWith("aux_"))) continue;
    if (token?.stem !== undefined && !have.endsWith(want.slice(token.stem))) continue;
    return { kind: "typo", expected: want, got: have };
  }

  return { kind: "wrong", best };
}
