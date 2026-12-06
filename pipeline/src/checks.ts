// Comprobaciones deterministas por ítem y por lección. Cada una devuelve los motivos de rechazo; vacío = pasa.
import { readFileSync } from "node:fs";
import { expand, grade, norm } from "@euskera/core";
import type { Sentence, Word } from "@euskera/schema";
import type { Item, Shell } from "./unit.ts";
import { parseItem } from "./unit.ts";

export type Check = "esquema" | "ids" | "cifras" | "grafías" | "tokens" | "vocabulario" | "corrector" | "lección";
export type Failure = { check: Check | "panel" | "audio"; reason: string };

// grafias_equivalentes.tsv: patrón -> forma batua. Una palabra que el patrón cambia no está en forma batua.
const GRAPHIES = readFileSync(new URL("../audio/grafias_equivalentes.tsv", import.meta.url), "utf8")
  .split("\n").filter((l) => l.trim() && !l.startsWith("#"))
  .map((l) => { const [pat, rep, why] = l.split("\t"); return { re: new RegExp(pat!), rep: rep!, why: why! }; });

const words = (s: string) => norm(s).split(" ").filter(Boolean);
const MAX_ACCEPTED = 24; // ADR 0003: como máximo 4 trozos permutables (4! = 24)

export type Context = {
  shell: Shell;
  words: Map<string, Word>;            // palabras válidas por id
  lessonOfSentence: Map<string, number>; // primera lección que usa cada frase
  lessonOfLemma: Map<string, number>;    // lección que presenta cada lema
  duplicates: Set<string>;
};

export function context(shell: Shell, items: Item[]): Context {
  const ids = items.filter((i) => i.kind !== "text").map((i) => `${i.kind}:${i.id}`);
  const duplicates = new Set(ids.filter((x, i) => ids.indexOf(x) !== i));
  const wordList = items.filter((i) => i.kind === "word").map(parseItem).flatMap((r) => (r.success ? [r.data as Word] : []));
  const byId = new Map(wordList.map((w) => [w.id as string, w]));
  const lessonOfSentence = new Map<string, number>();
  const lessonOfLemma = new Map<string, number>();
  shell.lessons.forEach((l, i) => {
    for (const s of l.sentences) if (!lessonOfSentence.has(s)) lessonOfSentence.set(s, i);
    for (const w of l.newWords) { const lemma = byId.get(w)?.lemma; if (lemma && !lessonOfLemma.has(lemma)) lessonOfLemma.set(lemma, i); }
  });
  return { shell, words: byId, lessonOfSentence, lessonOfLemma, duplicates };
}

function digitsOrAcronyms(text: string): string[] {
  const out: string[] = [];
  if (/\d/.test(text)) out.push(`"${text}" tiene cifras: el texto con audio se escribe como se dice`);
  if (/[€$%£]/.test(text)) out.push(`"${text}" tiene símbolos que se leen distinto de como se escriben`);
  const acr = text.match(/\b[A-ZÑ]{2,}\b/g);
  if (acr) out.push(`"${text}" tiene siglas (${acr.join(", ")}) sin forma hablada`);
  return out;
}

function nonBatua(text: string): string[] {
  return words(text).flatMap((w) => GRAPHIES.filter((g) => g.re.test(w) && w.replace(g.re, g.rep) !== w)
    .map((g) => `"${w}" no es la forma batua (${w.replace(g.re, g.rep)}): ${g.why}`));
}

function checkSentence(s: Sentence, ctx: Context): Failure[] {
  const f: Failure[] = [];
  const add = (check: Check, reasons: string[]) => reasons.forEach((reason) => f.push({ check, reason }));
  const lesson = ctx.lessonOfSentence.get(s.id);

  add("ids", [
    ...(ctx.duplicates.has(`sentence:${s.id}`) ? [`id de frase repetido: ${s.id}`] : []),
    ...(lesson === undefined ? [`la frase ${s.id} no está en ninguna lección`] : []),
  ]);
  add("cifras", [s.eu, ...s.euAccepted, ...s.tokens.map((t) => t.t)].flatMap(digitsOrAcronyms).filter((x, i, a) => a.indexOf(x) === i));
  add("grafías", [...new Set([s.eu, ...s.euAccepted].flatMap(nonBatua))]);

  const surface = words(s.eu), toks = s.tokens.map((t) => norm(t.t));
  add("tokens", [
    ...(surface.join(" ") !== toks.join(" ") ? [`los tokens (${toks.join(" ")}) no coinciden con la frase (${surface.join(" ")})`] : []),
    ...s.tokens.filter((t) => t.stem !== undefined && (t.stem < 1 || t.stem > t.t.length))
      .map((t) => `stem ${t.stem} fuera de "${t.t}" (${t.t.length} letras)`),
  ]);

  if (lesson !== undefined)
    add("vocabulario", s.tokens.filter((t) => (ctx.lessonOfLemma.get(t.lemma) ?? Infinity) > lesson)
      .map((t) => ctx.lessonOfLemma.has(t.lemma)
        ? `"${t.t}" (lema ${t.lemma}) se usa en la lección ${lesson + 1} pero se presenta en la ${ctx.lessonOfLemma.get(t.lemma)! + 1}`
        : `"${t.t}" (lema ${t.lemma}) no se presenta en ninguna lección`));

  const reasons: string[] = [];
  for (const [to, pats] of [["eu", [s.eu, ...s.euAccepted]], ["es", s.es]] as const)
    for (const p of pats) if (expand(p).length > MAX_ACCEPTED) reasons.push(`el patrón "${p}" acepta más de ${MAX_ACCEPTED} variantes`);
  for (const e of s.explanations)
    for (const wrong of expand(e.wrong)) {
      const v = grade(s, "eu", wrong);
      if (v.kind === "correct") reasons.push(`la respuesta prevista como incorrecta "${wrong}" se corrige como correcta`);
      else if (v.kind === "typo") reasons.push(`la respuesta prevista como incorrecta "${wrong}" se corrige como errata y no mostraría la explicación`);
      else if (v.why !== e.why) reasons.push(`"${wrong}" muestra otra explicación distinta de la suya`);
    }
  add("corrector", reasons);
  return f;
}

function checkWord(w: Word, ctx: Context): Failure[] {
  const f: Failure[] = [];
  const lessons = ctx.shell.lessons.flatMap((l, i) => (l.newWords.includes(w.id) ? [i] : []));
  if (ctx.duplicates.has(`word:${w.id}`)) f.push({ check: "ids", reason: `id de palabra repetido: ${w.id}` });
  if (lessons.length !== 1) f.push({ check: "ids", reason: `la palabra ${w.id} se presenta en ${lessons.length} lecciones; debe ser en una` });
  for (const r of [w.lemma, ...Object.values(w.forms)].flatMap(digitsOrAcronyms)) f.push({ check: "cifras", reason: r });
  for (const r of [w.lemma, ...Object.values(w.forms)].flatMap(nonBatua)) f.push({ check: "grafías", reason: r });
  return f;
}

export function checkItem(it: Item, ctx: Context): Failure[] {
  const p = parseItem(it);
  if (!p.success) return p.error.issues.map((i) => ({ check: "esquema", reason: `${i.path.join(".") || it.id}: ${i.message}` }));
  if (it.kind === "sentence") return checkSentence(p.data as Sentence, ctx);
  if (it.kind === "word") return checkWord(p.data as Word, ctx);
  return [];
}

// Reglas de lección (VISION, "Cómo sé que una lección está bien"). Se evalúan con los ítems aprobados.
export function checkLessons(shell: Shell, approved: { words: Map<string, Word>; sentences: Map<string, Sentence> }, seconds: (l: number) => number): Failure[] {
  const f: Failure[] = [];
  shell.lessons.forEach((l, i) => {
    const at = `lección ${i + 1} (${l.id})`;
    const sents = l.sentences.filter((s) => approved.sentences.has(s));
    const news = l.newWords.filter((w) => approved.words.has(w));
    if (sents.length < 3 || sents.length > 4) f.push({ check: "lección", reason: `${at}: tiene ${sents.length} frases aprobadas; necesita entre 3 y 4` });
    if (news.length < 1 || news.length > 7) f.push({ check: "lección", reason: `${at}: tiene ${news.length} palabras nuevas aprobadas; necesita entre 1 y 7` });
    const used = new Set(sents.flatMap((s) => approved.sentences.get(s)!.tokens.map((t) => t.lemma)));
    for (const w of news) if (!used.has(approved.words.get(w)!.lemma)) f.push({ check: "lección", reason: `${at}: la palabra nueva ${w} no aparece en ninguna de sus frases` });
    if (i > 0) {
      const earlier = new Set(shell.lessons.slice(0, i).flatMap((p) => p.newWords).map((w) => approved.words.get(w)?.lemma));
      if (![...used].some((x) => earlier.has(x))) f.push({ check: "lección", reason: `${at}: no repasa ninguna palabra de lecciones anteriores` });
    }
    const sec = seconds(i);
    if (sec < 180 || sec > 300) f.push({ check: "lección", reason: `${at}: dura unos ${Math.round(sec)} s; debe durar entre 3 y 5 minutos` });
  });
  for (const k of shell.guide.keySentences) if (!approved.sentences.has(k)) f.push({ check: "lección", reason: `la guía cita la frase ${k}, que no está aprobada` });
  return f;
}
