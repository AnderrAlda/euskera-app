// Fase 4: reglas lingüísticas. Ortografía batua con el analizador, tokens que casan con su frase
// y reglas del validador escritas como datos en content/rules/ (ADR 0004: nada de cifras ni siglas
// en el texto con audio sin su forma hablada).
import { z } from "zod";
import type { Speller } from "../speller";
import type { Corpus, Issue, PhaseResult, SourceFile } from "../types";

const Rule = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  why: z.string().min(10),                 // de dónde sale la regla (ADR, reporte...)
  on: z.enum(["eu", "audio"]),             // audio = `spoken` si la frase lo da, si no `eu`
  pattern: z.string().min(1),              // expresión regular (flag u) que no puede aparecer
  message: z.string().min(10),
  triggers: z.array(z.string()).min(1),    // textos que la regla debe detener
  passes: z.array(z.string()).default([]), // textos que la regla debe dejar pasar
}).strict();

const RulesFile = z.object({
  // Palabras correctas que el diccionario no conoce, cada una con su motivo.
  allow: z.array(z.object({ word: z.string().min(1), why: z.string().min(10) }).strict()).default([]),
  rules: z.array(Rule).default([]),
}).strict();

type Rule = z.infer<typeof Rule> & { regex: RegExp; file: string };
export type Rules = { allow: Set<string>; rules: Rule[] };
export type Language = { spell: Speller; rules: SourceFile[] };

/** Palabras de un texto, sin puntuación: lo que el analizador comprueba y los tokens deben repetir. */
export const words = (text: string) => text.match(/[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu) ?? [];

/** Valida los archivos de reglas. Una regla que no dispara su caso o detiene uno bueno es un error. */
export function parseRules(files: SourceFile[]): PhaseResult<Rules> {
  const issues: Issue[] = [];
  const out: Rules = { allow: new Set(), rules: [] };
  const ids = new Set<string>();
  for (const { file, data } of files) {
    const parsed = RulesFile.safeParse(data);
    if (!parsed.success) {
      for (const i of parsed.error.issues) issues.push({ file, path: i.path.map(String), message: i.message });
      continue;
    }
    parsed.data.allow.forEach((a) => out.allow.add(a.word.toLowerCase()));
    parsed.data.rules.forEach((r, i) => {
      const at = ["rules", i];
      const report = (sub: (string | number)[], message: string) => issues.push({ file, path: [...at, ...sub], message });
      if (ids.has(r.id)) report(["id"], `la regla «${r.id}» está repetida`);
      ids.add(r.id);
      let regex: RegExp;
      try {
        regex = new RegExp(r.pattern, "u");
      } catch (e) {
        return report(["pattern"], `la expresión de «${r.id}» no es válida: ${e instanceof Error ? e.message : String(e)}`);
      }
      r.triggers.forEach((t, j) => regex.test(t) || report(["triggers", j], `la regla «${r.id}» no detiene su caso «${t}»`));
      r.passes.forEach((t, j) => regex.test(t) && report(["passes", j], `la regla «${r.id}» detiene «${t}», que debería pasar`));
      out.rules.push({ ...r, regex, file });
    });
  }
  return issues.length ? { ok: false, issues } : { ok: true, value: out };
}

export function checkLanguage(corpus: Corpus, spell: Speller, { allow, rules }: Rules): Issue[] {
  const issues: Issue[] = [];
  // Las palabras con cifras o siglas («10:30etan», «BBKn») no las juzga el diccionario: las vigilan las
  // reglas de audio, y una frase que da su forma hablada puede llevarlas en `eu`.
  const misspelled = (w: string) => !/\p{N}|\p{Lu}{2}/u.test(w) && !allow.has(w.toLowerCase()) && !spell(w);

  for (const { value: s, file, path } of corpus.sentences) {
    const report = (sub: string[], message: string) => issues.push({ file, path: [...path, ...sub], message });

    const said = words(s.eu);
    const tokens = s.tokens.map((t) => t.t);
    if (said.join(" ") !== tokens.join(" "))
      report(["tokens"], `los tokens «${tokens.join(" ")}» no casan con la frase «${said.join(" ")}»`);

    for (const field of ["eu", "spoken"] as const)
      for (const w of words(s[field] ?? "").filter(misspelled))
        report([field], `«${w}» no es batua según el diccionario (si es correcta, añádela a allow en content/rules/)`);

    const texts = { eu: s.eu, audio: s.spoken ?? s.eu };
    for (const r of rules)
      if (r.regex.test(texts[r.on])) report([r.on === "audio" && s.spoken ? "spoken" : "eu"], `${r.message} [${r.id}]`);
  }

  for (const { value: w, file, path } of corpus.words)
    for (const [form, text] of Object.entries(w.forms))
      for (const x of words(text).filter(misspelled))
        issues.push({ file, path: [...path, "forms", form], message: `«${x}» no es batua según el diccionario` });
  return issues;
}
