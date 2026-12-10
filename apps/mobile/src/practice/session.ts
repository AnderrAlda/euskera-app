// Las sesiones de práctica (P27) del paquete vigente: el generador puro de @euskera/core con las tarjetas
// derivadas del registro, el día local y el motivo del onboarding.
import { practiceSession, practiceWeights, type PlannedExercise, type PracticeMode } from "@euskera/core";
import type { Pack } from "@euskera/schema";
import { playable } from "../exercises";
import { loadAnswers } from "../onboarding/answers";
import { localDay } from "../progress/log";
import type { useProgress } from "../progress/ProgressProvider";

export const MODES: readonly PracticeMode[] = ["smart", "personal"];

export const isMode = (m: unknown): m is PracticeMode => MODES.includes(m as PracticeMode);

export const PRACTICE: Record<PracticeMode, { title: string; detail: string; empty: string }> = {
  smart: {
    title: "Repaso inteligente",
    detail: "Las palabras y estructuras que estás olvidando, justo cuando toca repasarlas.",
    empty: "Hoy no tienes nada pendiente de repaso.",
  },
  personal: {
    title: "Práctica personalizada",
    detail: "Tus fallos y lo que aún no tienes asentado, según tu motivo para aprender.",
    empty: "Haz una lección y aquí tendrás tu práctica.",
  },
};

export function practiceFor(pack: Pack, srs: ReturnType<typeof useProgress>["srs"], mode: PracticeMode): PlannedExercise[] {
  return practiceSession({
    units: pack.units,
    sentences: new Map(pack.sentences.map((s) => [s.id as string, s])),
    words: new Map(pack.words.map((w) => [w.id as string, w])),
    cards: srs,
    today: localDay(new Date()),
    weights: practiceWeights(mode, loadAnswers()?.reason),
    keep: playable,
  });
}
