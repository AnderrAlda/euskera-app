// Prototipo desechable del corrector: expande patrones y distingue correcto / errata / error.
import type { z } from "zod";
import type { Sentence as SentenceS, Token as TokenS } from "./schema.ts";
type Sentence = z.infer<typeof SentenceS>;
type Token = z.infer<typeof TokenS>;

export const norm = (s: string) =>
  s.toLowerCase().normalize("NFC").replace(/[¿?¡!.,;:"«»()]/g, " ").replace(/\s+/g, " ").trim();

const perms = <T,>(xs: T[]): T[][] =>
  xs.length <= 1 ? [xs] : xs.flatMap((x, i) => perms([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]));

// [a|b|] alternativas; {x / y} permutables. Devuelve todas las cadenas aceptadas.
export function expand(pattern: string): string[] {
  const alt = pattern.match(/\[([^\[\]]*)\]/);
  if (alt) return alt[1].split("|").flatMap((a) => expand(pattern.replace(alt[0], a)));
  const perm = pattern.match(/\{([^{}]*)\}/);
  if (perm) return perms(perm[1].split("/").map((c) => c.trim())).flatMap((p) => expand(pattern.replace(perm[0], p.join(" "))));
  return [norm(pattern)];
}

const lev = (a: string, b: string) => {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
    {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
};

export type Verdict =
  | { kind: "correct" }
  | { kind: "typo"; expected: string; got: string }
  | { kind: "wrong"; why?: string; best: string };

export function grade(s: Sentence, to: "eu" | "es", answer: string): Verdict {
  const a = norm(answer);
  const accepted = to === "eu" ? [s.eu, ...s.euAccepted].flatMap(expand) : s.es.flatMap(expand);
  if (accepted.includes(a)) return { kind: "correct" };

  const byForm = new Map<string, Token>(s.tokens.map((t) => [norm(t.t), t]));
  for (const ok of accepted) {
    const want = ok.split(" "), got = a.split(" ");
    if (want.length !== got.length) continue;
    const diff = want.map((w, i) => [w, got[i]] as const).filter(([w, g]) => w !== g);
    if (diff.length !== 1) continue;
    const [w, g] = diff[0];
    if (lev(w, g) > (w.length > 6 ? 2 : 1)) continue;
    const tok = to === "eu" ? byForm.get(w) : undefined;
    // Si el token tiene sufijo marcado, el sufijo debe coincidir exactamente: un fallo ahí es gramática.
    if (tok?.stem !== undefined && w.length > tok.stem && !g.endsWith(w.slice(tok.stem))) continue;
    return { kind: "typo", expected: w, got: g };
  }
  const why = s.explanations.find((e) => expand(e.wrong).includes(a))?.why;
  return { kind: "wrong", why, best: accepted[0] };
}
