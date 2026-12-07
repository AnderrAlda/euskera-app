// Fase 5: cada respuesta prevista como incorrecta da error con su explicación. Las aceptadas no se
// comprueban: el corrector las expande con el mismo `expand`, así que son correctas por construcción.
import { expand, grade, type Verdict } from "@euskera/core";
import type { Corpus, Issue } from "./types";

const describe = (v: Verdict) => (v.kind === "wrong" ? `incorrecta${v.why ? ` (${v.why})` : ""}` : v.kind === "typo" ? "errata" : "correcta");

export function checkCorrector(corpus: Corpus): Issue[] {
  const issues: Issue[] = [];
  for (const { value: s, file, path } of corpus.sentences) {
    s.explanations.forEach((e, i) => {
      for (const x of expand(e.wrong)) {
        const v = grade(s, "eu", x);
        if (v.kind !== "wrong" || v.why !== e.why)
          issues.push({ file, path: [...path, "explanations", i, "wrong"], message: `«${x}» debería dar su explicación como error y el corrector la da por ${describe(v)}` });
      }
    });
  }
  return issues;
}
