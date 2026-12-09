// Prueba de nivel adaptativa (roadmap P22). Una escalera por niveles MCER: en cada nivel se hacen dos preguntas
// (tres si hay un acierto y un fallo); con dos aciertos el nivel queda superado y se sube, con dos fallos queda
// suspendido y se baja. Termina al encontrar la frontera: el resultado es el primer nivel que no domina (B2 si
// lo supera todo). Quien declara que ya sabe algo empieza en A2, así que la prueba también baja.
// Las preguntas las pone la app: aquí solo se dice de qué nivel y cuál de ellas (índice 0, 1 o 2).
import { Cefr, type Unit } from "@euskera/schema";
import { inPathOrder } from "./path";

const LEVELS = Cefr.options;
const TO_DECIDE = 2;

export type PlacementState =
  | { kind: "asking"; level: Cefr; index: number; right: number; passed: number; failed: number }
  | { kind: "done"; cefr: Cefr };

/** `declared` es el nivel que dijo en el onboarding: «cero» empieza en A1; lo demás, en A2. */
export const placementStart = (declared: "cero" | "algo" | "olvidado"): PlacementState =>
  asking(declared === "cero" ? 0 : 1, -1, LEVELS.length);

const asking = (level: number, passed: number, failed: number): PlacementState => ({
  kind: "asking", level: LEVELS[level], index: 0, right: 0, passed, failed,
});

export function placementAnswer(s: PlacementState, correct: boolean): PlacementState {
  if (s.kind === "done") return s;
  const right = s.right + (correct ? 1 : 0);
  const wrong = s.index + 1 - right;
  const level = LEVELS.indexOf(s.level);
  if (right === TO_DECIDE) {
    const next = level + 1;
    return next >= s.failed ? { kind: "done", cefr: LEVELS[Math.min(next, LEVELS.length - 1)] } : asking(next, level, s.failed);
  }
  if (wrong === TO_DECIDE) {
    const next = level - 1;
    return next <= s.passed ? { kind: "done", cefr: s.level } : asking(next, s.passed, level);
  }
  return { ...s, index: s.index + 1, right };
}

/** La primera unidad del nivel en el camino; si el nivel aún no tiene unidades, la última que haya. */
export function placementUnit(units: readonly Unit[], cefr: Cefr): string | null {
  const order = inPathOrder(units);
  const at = LEVELS.indexOf(cefr);
  return (order.find((u) => LEVELS.indexOf(u.cefr) >= at) ?? order.at(-1))?.id ?? null;
}
