// Ejecutor de lecciones (ARCHITECTURE, «Una lección»): la máquina de estados es un reductor puro.
// La pantalla despacha acciones, corrige con `grade` y registra los eventos; aquí no hay efectos.
import type { Exercise, GrammarTag, Sentence } from "@euskera/schema";
import type { EventBody, Instant } from "./events";
import { expand, type Verdict } from "./grade";
import { RULES } from "./rewards";

type Run = {
  total: number;
  index: number; // pregunta actual; en el resumen, igual a `total`
  results: Verdict["kind"][];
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
  | { type: "loaded"; total: number; lives: number; at: Instant }
  | { type: "answer"; verdict: Verdict }
  // `lives` son las vidas derivadas tras registrar la respuesta; `at`, el instante en que se sigue.
  | { type: "continue"; lives: number; at: Instant }
  | { type: "recover" }
  | { type: "quit" }
  | { type: "finish" };

export const start: LessonState = { status: "loading" };

/** Una acción que no sale del estado actual devuelve el mismo estado. */
export function lessonReducer(state: LessonState, action: LessonAction): LessonState {
  switch (action.type) {
    case "loaded": {
      // Una lección sin ejercicios no tiene preguntas que hacer: se queda cargando.
      if (state.status !== "loading" || action.total < 1) return state;
      const run = { total: action.total, index: 0, results: [], combo: 0, bestCombo: 0, startedAt: action.at };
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
        combo,
        bestCombo: Math.max(state.bestCombo, combo),
      };
    }
    case "continue": {
      if (state.status !== "answered" && state.status !== "explaining") return state;
      const { total, results, combo, bestCombo, startedAt } = state;
      const run = { total, results, combo, bestCombo, startedAt };
      const index = state.index + 1;
      if (index === total) return { ...run, index, status: "summary", endedAt: action.at };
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

/** Precisión (aciertos y erratas sobre respuestas), duración y combo; una errata no quita la lección perfecta. */
export function lessonSummary(s: FinishedLesson) {
  const ok = s.results.filter((r) => r !== "wrong").length;
  return { accuracy: ok / s.results.length, ms: s.endedAt - s.startedAt, combo: s.bestCombo, perfect: ok === s.results.length };
}

export function lessonDone(s: FinishedLesson, lesson: string): EventBody {
  const { perfect, combo } = lessonSummary(s);
  return { type: "lesson_done", lesson, xp: RULES.LESSON_XP, perfect, combo };
}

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
