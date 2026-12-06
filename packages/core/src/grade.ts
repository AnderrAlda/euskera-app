// Corrector. Por ahora solo compara con las respuestas aceptadas tras normalizar; las erratas
// (Damerau) y las explicaciones por error previsto llegan con el formato del ADR 0003.
import type { Accepted } from "@euskera/schema";

export type Verdict =
  | { kind: "correct" }
  | { kind: "typo"; expected: string; got: string }
  | { kind: "wrong"; why?: string; best: string };

const normalize = (s: string) =>
  s.normalize("NFC").toLowerCase().replace(/[¿?¡!.,;:"«»()]/g, " ").replace(/\s+/g, " ").trim();

export function grade(got: string, accepted: Accepted): Verdict {
  const g = normalize(got);
  return accepted.some((a) => normalize(a) === g) ? { kind: "correct" } : { kind: "wrong", best: accepted[0] };
}
