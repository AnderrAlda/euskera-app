// Ejecutor de lecciones (ARCHITECTURE, «Una lección»): la máquina de estados es un reductor puro.
// La pantalla despacha acciones, corrige con `grade` y registra los eventos; aquí no hay efectos.
import type { Exercise, GrammarTag, Lesson, Sentence, Unit, Word } from "@euskera/schema";
import type { EventBody, ExerciseRef, Instant, ProgressEvent, ReportTopic } from "./events";
import { expand, type Verdict } from "./grade";
import { RULES } from "./rewards";

export type WrongVerdict = Extract<Verdict, { kind: "wrong" }>;
export type Miss = { index: number; verdict: WrongVerdict };

export type LessonKind = Lesson["kind"];

type Run = {
  kind: LessonKind;
  total: number;
  index: number; // pregunta actual; en el resumen, igual a `total`
  results: Verdict["kind"][];
  misses: Miss[]; // los fallos, para la revisión del final
  combo: number;
  bestCombo: number;
  startedAt: Instant;
};

export type LessonState =
  | { status: "loading" }
  | (Run & { status: "asking" | "out_of_lives" })
  | (Run & { status: "answered" | "explaining"; verdict: Verdict })
  | (Run & { status: "summary" | "done"; endedAt: Instant })
  | { status: "quit" };

export type LessonAction =
  | { type: "loaded"; total: number; lives: number; at: Instant; kind?: LessonKind }
  | { type: "answer"; verdict: Verdict }
  // `lives` son las vidas derivadas tras registrar la respuesta; `at`, el instante en que se sigue.
  | { type: "continue"; lives: number; at: Instant }
  | { type: "recover" }
  | { type: "quit" }
  | { type: "finish" };

export const start: LessonState = { status: "loading" };

/** Aprobar un salto (`jump_test`) pide este porcentaje de aciertos; las erratas cuentan como aciertos. */
export const JUMP_PASS = 0.8;

/** Los fallos que admite un salto de `total` preguntas sin suspender. */
export const allowedMisses = (total: number) => Math.floor(total * (1 - JUMP_PASS) + 1e-9);

/** La maestría es la unidad sin ayudas: no enseña las pistas de las palabras. */
export const showsHints = (kind: LessonKind) => kind !== "mastery";

const failed = (s: Pick<Run, "kind" | "total" | "misses">) => s.kind === "jump_test" && s.misses.length > allowedMisses(s.total);

/** Una acción que no sale del estado actual devuelve el mismo estado. */
export function lessonReducer(state: LessonState, action: LessonAction): LessonState {
  switch (action.type) {
    case "loaded": {
      // Una lección sin ejercicios no tiene preguntas que hacer: se queda cargando.
      if (state.status !== "loading" || action.total < 1) return state;
      const run = { kind: action.kind ?? "lesson", total: action.total, index: 0, results: [], misses: [], combo: 0, bestCombo: 0, startedAt: action.at };
      return { ...run, status: action.lives > 0 ? "asking" : "out_of_lives" };
    }
    case "answer": {
      if (state.status !== "asking") return state;
      const { verdict } = action;
      const combo = verdict.kind === "wrong" ? 0 : state.combo + 1;
      return {
        ...state,
        status: verdict.kind === "wrong" ? "explaining" : "answered",
        verdict,
        results: [...state.results, verdict.kind],
        misses: verdict.kind === "wrong" ? [...state.misses, { index: state.index, verdict }] : state.misses,
        combo,
        bestCombo: Math.max(state.bestCombo, combo),
      };
    }
    case "continue": {
      if (state.status !== "answered" && state.status !== "explaining") return state;
      const { kind, total, results, misses, combo, bestCombo, startedAt } = state;
      const run = { kind, total, results, misses, combo, bestCombo, startedAt };
      const index = state.index + 1;
      // Un salto que ya no se puede aprobar termina ahí: no tiene sentido seguir preguntando.
      if (index === total || failed(state)) return { ...run, index, status: "summary", endedAt: action.at };
      return { ...run, index, status: action.lives > 0 ? "asking" : "out_of_lives" };
    }
    case "recover":
      return state.status === "out_of_lives" ? { ...state, status: "asking" } : state;
    case "quit":
      return state.status === "asking" || state.status === "answered" || state.status === "explaining" || state.status === "out_of_lives"
        ? { status: "quit" }
        : state;
    case "finish":
      return state.status === "summary" ? { ...state, status: "done" } : state;
  }
}

export type FinishedLesson = Extract<LessonState, { status: "summary" | "done" }>;

/**
 * Precisión (aciertos y erratas sobre respuestas), duración y combo; una errata no quita la lección perfecta.
 * `passed`: un salto suspendido no cuenta como hecho; el resto de tipos, sí.
 */
export function lessonSummary(s: FinishedLesson) {
  const ok = s.results.filter((r) => r !== "wrong").length;
  const passed = !failed(s);
  return { accuracy: ok / s.results.length, ms: s.endedAt - s.startedAt, combo: s.bestCombo, perfect: ok === s.results.length, passed };
}

/** El evento de lección hecha, o `null` si es un salto suspendido (no se registra nada y el camino no cambia). */
export function lessonDone(s: FinishedLesson, lesson: string): EventBody | null {
  const { perfect, combo, passed } = lessonSummary(s);
  if (!passed) return null;
  return { type: "lesson_done", lesson, xp: RULES.LESSON_XP, perfect, combo };
}

export type ReviewGroup = { tag: GrammarTag | null; misses: Miss[] };

/** La revisión: los fallos agrupados por la etiqueta del error, en orden de aparición; los que no la tienen, al final. */
export function reviewGroups(misses: readonly Miss[]): ReviewGroup[] {
  const groups = new Map<GrammarTag | null, Miss[]>();
  for (const m of misses) {
    const tag = m.verdict.tag ?? null;
    groups.set(tag, [...(groups.get(tag) ?? []), m]);
  }
  const untagged = groups.get(null);
  groups.delete(null);
  return [...[...groups].map(([tag, misses]) => ({ tag, misses })), ...(untagged ? [{ tag: null, misses: untagged }] : [])];
}

export const REPORT_MAX = 500;

export function reportEvent(exercise: ExerciseRef, text: string): Extract<EventBody, { type: "report" }> {
  return { type: "report", exercise, text: text.trim().slice(0, REPORT_MAX) };
}

/** Un mensaje del formulario de la ayuda (P82): entra como reporte, con su tema y sin ejercicio. */
export function supportEvent(topic: ReportTopic, text: string): Extract<EventBody, { type: "report" }> {
  return { type: "report", topic, text: text.trim().slice(0, REPORT_MAX) };
}

/** Si el registro ya tiene un reporte de ese ejercicio. */
export const isReported = (events: readonly ProgressEvent[], ref: ExerciseRef) =>
  events.some(
    (e) => e.type === "report" && e.exercise?.version === ref.version && e.exercise.lesson === ref.lesson && e.exercise.index === ref.index,
  );

/** Lo que practica una respuesta: los lemas y las etiquetas de la frase, sin repetir. */
export function practiced(sentence: Sentence): { words: string[]; tags: GrammarTag[] } {
  return {
    words: [...new Set(sentence.tokens.map((t) => t.lemma))],
    tags: [...new Set(sentence.tokens.flatMap((t) => t.tags))],
  };
}

/** La primera forma de un patrón de respuesta, para enseñarla: «[yo|] quiero un café» → «Yo quiero un café». */
export function shown(pattern: string): string {
  const first = expand(pattern)[0];
  return first.charAt(0).toUpperCase() + first.slice(1);
}

type Option = Extract<Exercise, { kind: "choose_translation" }>["options"][number];

export function gradeChoice(options: readonly Option[], chosen: number): Verdict {
  const pick = options[chosen];
  if (pick.correct) return { kind: "correct" };
  const best = options.find((o) => o.correct)!.text;
  return pick.why ? { kind: "wrong", why: pick.why, best } : { kind: "wrong", best };
}

/** Un ejercicio de la lección en curso; `unit`, `lesson` e `index` dicen de dónde sale (para reportarlo). */
export type PlannedExercise = { exercise: Exercise; unit: string; lesson: string; index: number };

/** Las preguntas de un repaso de unidad. */
export const REVIEW_SIZE = 8;

const sentenceOf = (e: Exercise): string | null =>
  "sentence" in e ? e.sentence : e.kind === "complete_dialogue" ? e.turns[e.blankTurn] : null;

/** Lo que practica un ejercicio: la frase que pregunta (o el turno que se completa) o las palabras que empareja. */
export function exercisePractice(
  e: Exercise,
  sentences: ReadonlyMap<string, Sentence>,
  words: ReadonlyMap<string, Word>,
): { words: string[]; tags: GrammarTag[]; sentence: string | null } {
  const sentence = sentenceOf(e);
  const s = sentence === null ? undefined : sentences.get(sentence);
  if (s) return { ...practiced(s), sentence };
  if (e.kind === "match_pairs") return { words: e.words.flatMap((w) => words.get(w)?.lemma ?? []), tags: [], sentence: null };
  return { words: [], tags: [], sentence };
}

/** Lo que el usuario ha desactivado en los ajustes (P20). */
export type SkillsOff = { listening: boolean; speaking: boolean };

/**
 * El sustituto del generador: sin escucha o sin habla, el ejercicio de la frase pasa a traducirla al euskera escribiendo,
 * para no perder práctica del auxiliar y los casos. Decir lo que muestra una imagen no tiene frase que escribir: sale (null).
 */
export const writtenInstead =
  (off: SkillsOff) =>
  (e: Exercise): Exercise | null => {
    const gone = (off.listening && (e.kind === "listen_type" || e.kind === "listen_choose")) || (off.speaking && (e.kind === "speak" || e.kind === "say_image"));
    if (!gone) return e;
    return "sentence" in e ? { kind: "translate", sentence: e.sentence, to: "eu", input: "type", extraTiles: [] } : null;
  };

const sameKey = (e: Exercise) => JSON.stringify(e);

/**
 * Cambia cada ejercicio por su sustituto y quita los que no tienen o la app no sabe mostrar. Un sustituto igual a otro
 * ejercicio que ya queda (escucha y habla de la misma frase, o la misma traducción ya escrita) no se repite.
 */
function fitted<T extends { exercise: Exercise }>(planned: readonly T[], keep: (e: Exercise) => boolean, swap: (e: Exercise) => Exercise | null): T[] {
  const out = planned.flatMap((p) => {
    const exercise = swap(p.exercise);
    return exercise && keep(exercise) ? [{ p: { ...p, exercise }, swapped: exercise !== p.exercise }] : [];
  });
  const own = new Set(out.filter((o) => !o.swapped).map((o) => sameKey(o.p.exercise)));
  return out
    .filter((o) => {
      if (!o.swapped) return true;
      const key = sameKey(o.p.exercise);
      if (own.has(key)) return false;
      own.add(key);
      return true;
    })
    .map((o) => o.p);
}

const wordsKey = (words: readonly string[]) => [...new Set(words)].sort().join(" ");

/**
 * Los ejercicios que hace una lección. El repaso de unidad junta sus ejercicios y los de las lecciones obligatorias
 * de la unidad, uno por frase, y pone primero las frases más falladas (respuestas `wrong` con los mismos lemas que la
 * frase, ver `practiced`); a igualdad, los del repaso y luego en el orden de la unidad.
 */
export function lessonPlan(
  unit: Unit,
  lesson: Lesson,
  sentences: ReadonlyMap<string, Sentence>,
  events: readonly ProgressEvent[],
  keep: (e: Exercise) => boolean = () => true, // los que la app sabe mostrar
  swap: (e: Exercise) => Exercise | null = (e) => e, // ver `writtenInstead`
): PlannedExercise[] {
  const own = fitted(lesson.exercises.map((exercise, index) => ({ exercise, unit: unit.id, lesson: lesson.id, index })), keep, swap);
  if (lesson.kind !== "unit_review") return own;

  const misses = new Map<string, number>();
  for (const e of events) {
    if (e.type !== "answer" || e.verdict !== "wrong") continue;
    const key = wordsKey(e.words);
    misses.set(key, (misses.get(key) ?? 0) + 1);
  }
  const score = (e: Exercise) => {
    const id = sentenceOf(e);
    const s = id === null ? undefined : sentences.get(id);
    return s ? (misses.get(wordsKey(practiced(s).words)) ?? 0) : 0;
  };

  const pool = [
    ...own,
    ...unit.lessons
      .filter((l) => l.kind === "lesson" || l.kind === "checkpoint")
      .flatMap((l) => fitted(l.exercises.map((exercise, index) => ({ exercise, unit: unit.id, lesson: l.id, index })), keep, swap)),
  ];
  const seen = new Set<string>();
  const once = pool.filter(({ exercise }) => {
    const s = sentenceOf(exercise);
    if (s === null) return true;
    if (seen.has(s)) return false;
    seen.add(s);
    return true;
  });
  return once
    .map((p) => ({ p, n: score(p.exercise) }))
    .sort((a, b) => b.n - a.n) // estable: a igualdad, el orden del pozo
    .slice(0, REVIEW_SIZE)
    .map(({ p }) => p);
}
