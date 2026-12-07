// Fase 5: cada patrón de respuesta de cada frase se comporta como el autor espera ante el corrector.
import { expand, grade, type Verdict } from "@euskera/core";
import type { Corpus, Issue, Path } from "./types";

const describe = (v: Verdict) => (v.kind === "wrong" ? `incorrecta${v.why ? ` (${v.why})` : ""}` : v.kind === "typo" ? "errata" : "correcta");

export function checkCorrector(corpus: Corpus): Issue[] {
  const issues: Issue[] = [];
  for (const { value: s, file, path } of corpus.sentences) {
    const report = (sub: Path, got: string, message: string) =>
      issues.push({ file, path: [...path, ...sub], message: `«${got}» ${message}` });

    const accept = (sub: Path, pattern: string, to: "eu" | "es") => {
      for (const x of expand(pattern)) {
        const v = grade(s, to, x);
        if (v.kind !== "correct") report(sub, x, `debería aceptarse al responder en ${to} y el corrector la da por ${describe(v)}`);
      }
    };
    accept(["eu"], s.eu, "eu");
    s.euAccepted.forEach((p, i) => accept(["euAccepted", i], p, "eu"));
    s.es.forEach((p, i) => accept(["es", i], p, "es"));

    s.explanations.forEach((e, i) => {
      for (const x of expand(e.wrong)) {
        const v = grade(s, "eu", x);
        if (v.kind !== "wrong" || v.why !== e.why) report(["explanations", i, "wrong"], x, `debería dar su explicación como error y el corrector la da por ${describe(v)}`);
      }
    });
  }
  return issues;
}
