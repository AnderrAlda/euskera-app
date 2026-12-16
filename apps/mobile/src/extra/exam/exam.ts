// Preparación de examen (P59): simulacros con la estructura pública de las pruebas de perfil lingüístico. Aquí solo lo
// puro: las preguntas en el orden de la prueba y el resultado orientativo. La app prepara; nunca certifica.
import { shuffled, type Verdict } from "@euskera/core";
import type { ExamPart, ExamSet, Exercise } from "@euskera/schema";

export const PARTS: Record<ExamPart, { title: string; eu: string }> = {
  reading: { title: "Comprensión lectora", eu: "Irakurmena" },
  listening: { title: "Comprensión oral", eu: "Entzumena" },
  structures: { title: "Estructuras y vocabulario", eu: "Egiturak" },
  writing: { title: "Expresión escrita", eu: "Idazmena" },
  speaking: { title: "Expresión oral", eu: "Mintzamena" },
};

/** Lo que el simulacro es y no es: se dice al empezar y al dar el resultado. */
export const NOT_A_CERTIFICATE = "Es un simulacro para prepararte: no es un examen oficial, no certifica ningún perfil y no predice tu nota.";

export type ExamStep = { part: ExamPart; exercise: Exercise };

/**
 * Las preguntas del simulacro, parte a parte. Lo que no se puede plantear (sin clip, sin reconocedor, o la escucha o
 * el habla desactivadas) se salta sin cambiarlo por la versión escrita: si se salta entera, esa parte queda sin
 * practicar; si solo se salta alguna, la parte cuenta con las que quedan.
 */
export function examSteps(exam: ExamSet, canAsk: (e: Exercise) => boolean): ExamStep[] {
  return exam.sections.flatMap((s, si) =>
    s.exercises.flatMap((e, i) => (canAsk(e) ? [{ part: s.part, exercise: withShuffledOptions(e, `${exam.id}/${si}/${i}`) }] : [])),
  );
}

/**
 * El contenido pone la opción correcta la primera. En una lección da igual, pero en un simulacro «siempre la primera»
 * daría el resultado hecho: se barajan, con una semilla estable para que el orden no cambie entre renders.
 */
function withShuffledOptions(e: Exercise, seed: string): Exercise {
  if (!("options" in e) || !e.options) return e;
  return { ...e, options: shuffled<unknown>(e.options, seed) } as Exercise;
}

/** «ready»: todas las partes al 70 % o más y ninguna sin practicar; «close»: la mitad o más bien; «keep»: menos. */
export type ExamBand = "ready" | "close" | "keep";
export type ExamResult = {
  parts: { part: ExamPart; right: number; total: number }[];
  skipped: ExamPart[];
  right: number;
  total: number;
  band: ExamBand;
};

const READY = 0.7;
const CLOSE = 0.5;

/** El resultado orientativo. `verdicts[i]` es el de `steps[i]`; una mal resuelta cuenta como fallo. */
export function examResult(exam: ExamSet, steps: ExamStep[], verdicts: readonly Verdict["kind"][]): ExamResult {
  const parts = exam.sections
    .map(({ part }) => {
      const mine = steps.flatMap((s, i) => (s.part === part ? [verdicts[i]] : []));
      return { part, right: mine.filter((v) => v === "correct" || v === "typo").length, total: mine.length };
    })
    .filter((p) => p.total > 0);
  const skipped = exam.sections.map((s) => s.part).filter((part) => !parts.some((p) => p.part === part));
  const right = parts.reduce((n, p) => n + p.right, 0);
  const total = parts.reduce((n, p) => n + p.total, 0);
  const ready = skipped.length === 0 && parts.every((p) => p.right >= READY * p.total);
  const band: ExamBand = total > 0 && ready ? "ready" : total > 0 && right >= CLOSE * total ? "close" : "keep";
  return { parts, skipped, right, total, band };
}
