// Orquestación: evalúa cada ítem (comprobaciones deterministas y, si pasan, panel), regenera lo rechazado,
// descarta lo que no se arregla, comprueba las lecciones, genera el audio y compila el paquete con su informe.
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Sentence, Word } from "@euskera/schema";
import { buildAudio, clipPath } from "./audio.ts";
import { checkItem, checkLessons, context, type Failure } from "./checks.ts";
import { deriveLesson, seconds } from "./exercises.ts";
import { regenerate } from "./generate.ts";
import { spentUsd } from "./models.ts";
import { consensus, PanelCache, type PanelResult } from "./panel.ts";
import { loadUnit, parseItem, saveUnit, type Item, type Shell } from "./unit.ts";

export type Outcome = { kind: Item["kind"]; id: string; hash: string; failures: Failure[]; panel?: PanelResult };

const panelFailures = (p: PanelResult): Failure[] => p.reviews.flatMap((r) =>
  r.aprobado && !r.problemas.length ? [] : r.problemas.length
    ? r.problemas.map((x) => ({ check: "panel" as const, reason: `${r.model}: [${x.campo}] ${x.motivo}` }))
    : [{ check: "panel" as const, reason: `${r.model}: no lo aprueba` }]);

// `only` limita qué ítems se evalúan; el contexto (ids, vocabulario) siempre se calcula con la unidad entera.
export async function evaluate(shell: Shell, items: Item[], cache: PanelCache, only = (_: Item) => true): Promise<Outcome[]> {
  const ctx = context(shell, items);
  return Promise.all(items.filter(only).map(async (it) => {
    const base = { kind: it.kind, id: it.id, hash: it.hash };
    const failures = checkItem(it, ctx);
    if (failures.length) return { ...base, failures }; // el panel solo revisa lo que pasa las comprobaciones baratas
    const panel = await cache.get(it, shell);
    return { ...base, panel, failures: consensus(panel) ? [] : panelFailures(panel) };
  }));
}

// Quita ítems de la unidad y de sus lecciones. La guía no se puede descartar: si falla, falla la unidad.
function discard(shell: Shell, out: Outcome[]): Shell {
  const gone = (kind: string) => new Set(out.filter((o) => o.kind === kind).map((o) => o.id));
  const w = gone("word"), s = gone("sentence"), n = gone("text");
  const id = (x: unknown) => String((x as { id?: unknown }).id);
  return {
    ...shell,
    words: shell.words.filter((x) => !w.has(id(x))), sentences: shell.sentences.filter((x) => !s.has(id(x))), notes: shell.notes.filter((x) => !n.has(id(x))),
    lessons: shell.lessons.map((l) => ({ ...l, newWords: l.newWords.filter((x) => !w.has(x)), sentences: l.sentences.filter((x) => !s.has(x)) })),
    guide: { ...shell.guide, keySentences: shell.guide.keySentences.filter((x) => !s.has(x)) },
  };
}

function applyFix(shell: Shell, fix: Awaited<ReturnType<typeof regenerate>>): Shell {
  const merge = (list: unknown[], repl: { id: string }[]) => {
    const byId = new Map(repl.map((r) => [r.id, r]));
    const ids = new Set(list.map((x) => String((x as { id?: unknown }).id)));
    return [...list.map((x) => byId.get(String((x as { id?: unknown }).id)) ?? x), ...repl.filter((r) => !ids.has(r.id))];
  };
  return {
    ...shell, words: merge(shell.words, fix.words), sentences: merge(shell.sentences, fix.sentences), notes: merge(shell.notes, fix.notes),
    guide: fix.guide ? { ...shell.guide, body: fix.guide } : shell.guide, lessons: fix.lessons ?? shell.lessons,
  };
}

export type Report = {
  unit: string; mode: "build" | "verify";
  rounds: { round: number; items: number; rejected: Outcome[] }[];
  discarded: Outcome[]; lessons: Failure[]; audio: ReturnType<typeof buildAudio>;
  approved: { words: number; sentences: number; texts: number }; lessonSeconds: number[]; ok: boolean; spentUsd: number;
};

export async function build(unitPath: string, opts: { fix: boolean; rounds?: number; audio?: boolean; lessonRounds?: number }): Promise<Report> {
  const dir = dirname(unitPath);
  const cache = new PanelCache(join(dir, "review.json"));
  let { shell, items } = loadUnit(unitPath);
  const report: Report = { unit: shell.id, mode: opts.fix ? "build" : "verify", rounds: [], discarded: [], lessons: [], audio: {},
    approved: { words: 0, sentences: 0, texts: 0 }, lessonSeconds: [], ok: false, spentUsd: 0 };

  // Rondas: evaluar, y en modo build regenerar lo rechazado con sus motivos.
  let outcomes: Outcome[] = [];
  for (let round = 0; ; round++) {
    console.log(`== ${shell.id}: ronda ${round + 1}, ${items.length} ítems`);
    outcomes = await evaluate(shell, items, cache);
    const rejected = outcomes.filter((o) => o.failures.length);
    report.rounds.push({ round: round + 1, items: items.length, rejected });
    console.log(`   ${rejected.length} rechazados`);
    if (!rejected.length || !opts.fix || round >= (opts.rounds ?? 2)) break;
    shell = applyFix(shell, await regenerate(shell, rejected));
    saveUnit(unitPath, shell);
    ({ shell, items } = loadUnit(unitPath));
  }

  // Descarte en cascada: quitar una palabra puede dejar frases con vocabulario sin presentar.
  for (let rejected = outcomes.filter((o) => o.failures.length); opts.fix && rejected.length; ) {
    if (rejected.some((o) => o.id === "guide")) break;
    report.discarded.push(...rejected);
    shell = discard(shell, rejected);
    saveUnit(unitPath, shell);
    ({ shell, items } = loadUnit(unitPath));
    outcomes = await evaluate(shell, items, cache);
    rejected = outcomes.filter((o) => o.failures.length);
  }

  const ok = (kind: Item["kind"]) => items.filter((it) => it.kind === kind && outcomes.some((o) => o.hash === it.hash && !o.failures.length));
  const words = new Map(ok("word").map((it) => { const w = parseItem(it).data as Word; return [w.id as string, w]; }));
  const sentences = new Map(ok("sentence").map((it) => { const s = parseItem(it).data as Sentence; return [s.id as string, s]; }));

  // Audio: una frase sin clip válido tras todos los intentos no se publica.
  if (opts.audio !== false) {
    report.audio = buildAudio([...sentences.values()].map((s) => ({ id: s.id, text: s.eu })), join(dir, "audio.json"), join(dir, "phonemes.json"));
    const noAudio = [...sentences.keys()].filter((id) => "failed" in (report.audio[id] ?? { failed: true }));
    for (const id of noAudio) {
      const o: Outcome = { kind: "sentence", id, hash: "", failures: [{ check: "audio", reason: "ningún clip pasó el filtro tras 3 semillas y la otra voz" }] };
      outcomes.push(o);
      if (opts.fix) { report.discarded.push(o); sentences.delete(id); }
    }
    if (opts.fix && noAudio.length) { shell = discard(shell, noAudio.map((id) => ({ kind: "sentence", id, hash: "", failures: [] }))); saveUnit(unitPath, shell); }
  }

  const lessons = shell.lessons.map((_, i) => deriveLesson(shell, i, words, sentences));
  report.lessonSeconds = lessons.map((l) => seconds(l.exercises));
  report.lessons = checkLessons(shell, { words, sentences }, (i) => report.lessonSeconds[i]!);
  const known = new Set(items.map((i) => i.id));
  for (const l of shell.lessons) for (const id of [...l.sentences, ...l.newWords]) if (!known.has(id)) report.lessons.push({ check: "ids", reason: `la lección ${l.id} cita ${id}, que no existe` });
  report.approved = { words: words.size, sentences: sentences.size, texts: ok("text").length };
  report.ok = !outcomes.some((o) => o.failures.length) && !report.lessons.length;
  cache.save(items);
  report.spentUsd = spentUsd;

  // Un descarte puede dejar una lección fuera de sus reglas: se regenera con esos motivos y se vuelve a construir.
  // Lo ya aprobado sale de las cachés del panel y del audio, así que solo se paga lo nuevo.
  const lessonRounds = opts.lessonRounds ?? 2;
  if (opts.fix && report.lessons.length && !outcomes.some((o) => o.id === "guide" && o.failures.length) && lessonRounds > 0) {
    console.log(`== ${shell.id}: ${report.lessons.length} fallos de lección; se regenera`);
    const reasons = [{ kind: "lecciones", id: shell.id, failures: report.lessons }, ...report.discarded];
    saveUnit(unitPath, applyFix(shell, await regenerate(shell, reasons)));
    const next = await build(unitPath, { ...opts, lessonRounds: lessonRounds - 1 });
    const offset = report.rounds.length;
    return { ...next, rounds: [...report.rounds, ...next.rounds.map((r) => ({ ...r, round: r.round + offset }))],
      discarded: [...report.discarded, ...next.discarded] };
  }

  if (report.ok) {
    const dist = join(dirname(new URL(import.meta.url).pathname), "../../dist", shell.cefr.toLowerCase());
    mkdirSync(join(dist, "audio"), { recursive: true });
    const clips = Object.fromEntries(Object.entries(report.audio).flatMap(([id, c]) => ("hash" in c ? [[id, `audio/${c.hash}.wav`]] : [])));
    for (const rel of Object.values(clips)) copyFileSync(clipPath(rel.slice(6, -4)), join(dist, rel));
    writeFileSync(join(dist, `${shell.id}.json`), JSON.stringify({
      unit: { id: shell.id, cefr: shell.cefr, situation: shell.situation, title: shell.title, guide: shell.guide, notes: shell.notes, lessons },
      words: [...words.values()], sentences: [...sentences.values()], audio: clips,
    }, null, 1));
  }
  return report;
}
