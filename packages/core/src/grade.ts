// Corrector (ADR 0003): expande los patrones de respuesta y distingue correcto, errata y error.
import type { Sentence, Token } from "@euskera/schema";

export type Verdict =
  | { kind: "correct" }
  | { kind: "typo"; expected: string; got: string }
  | { kind: "wrong"; why?: string; best: string };

export const norm = (s: string) =>
  s.toLowerCase().normalize("NFC").replace(/[¿?¡!.,;:"«»()]/g, " ").replace(/\s+/g, " ").trim();

const perms = <T,>(xs: T[]): T[][] =>
  xs.length <= 1 ? [xs] : xs.flatMap((x, i) => perms([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]));

// [a|b|] alternativas ([a|] = opcional); {x / y} trozos en cualquier orden. Devuelve las cadenas aceptadas.
export function expand(pattern: string): string[] {
  const alt = pattern.match(/\[([^[\]]*)\]/);
  if (alt) return alt[1]!.split("|").flatMap((a) => expand(pattern.replace(alt[0], a)));
  const perm = pattern.match(/\{([^{}]*)\}/);
  if (perm) return perms(perm[1]!.split("/").map((c) => c.trim())).flatMap((p) => expand(pattern.replace(perm[0], p.join(" "))));
  return [norm(pattern)];
}

// Distancia de Damerau: una transposición cuenta 1, así "extean" por "etxean" es errata.
function damerau(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1);
    }
  return d[a.length]![b.length]!;
}

export const accepted = (s: Sentence, to: "eu" | "es") =>
  to === "eu" ? [s.eu, ...s.euAccepted].flatMap(expand) : s.es.flatMap(expand);

export function grade(s: Sentence, to: "eu" | "es", answer: string): Verdict {
  const a = norm(answer);
  const ok = accepted(s, to);
  if (ok.includes(a)) return { kind: "correct" };

  const byForm = new Map<string, Token>(s.tokens.map((t) => [norm(t.t), t]));
  for (const want of ok) {
    const w = want.split(" "), g = a.split(" ");
    if (w.length !== g.length) continue;
    const diff = w.flatMap((x, i) => (x === g[i] ? [] : [[x, g[i]!] as const]));
    if (diff.length !== 1) continue;
    const [exp, got] = diff[0]!;
    if (damerau(exp, got) > (exp.length > 6 ? 2 : 1)) continue;
    const tok = to === "eu" ? byForm.get(exp) : undefined;
    // Un fallo en el sufijo marcado es gramática, no errata.
    if (tok?.stem !== undefined && exp.length > tok.stem && !got.endsWith(exp.slice(tok.stem))) continue;
    return { kind: "typo", expected: exp, got };
  }
  const why = s.explanations.find((e) => expand(e.wrong).includes(a))?.why;
  return { kind: "wrong", why, best: ok[0]! };
}
