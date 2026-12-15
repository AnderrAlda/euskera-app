// Las sesiones de práctica del paquete vigente: el generador puro de @euskera/core con las tarjetas derivadas del
// registro, el día local y el motivo del onboarding. Repaso inteligente y práctica personalizada (P27); práctica de
// errores, con foco en las etiquetas gramaticales más falladas, y práctica de gramática por módulos (P28). Práctica de
// escucha, solo con los ejercicios de audio ya vistos (P30).
import {
  GRAMMAR_MODULES,
  grammarFocus,
  mistakesByTag,
  practiceSession,
  practiceWeights,
  type GrammarModuleId,
  type PlannedExercise,
  type PracticeMode,
  writtenInstead,
} from "@euskera/core";
import type { Pack } from "@euskera/schema";
import { sentenceAudio } from "../audio/player";
import { playableWith } from "../exercises";
import { loadAnswers } from "../onboarding/answers";
import { loadSettings, skillsOff } from "../settings/settings";
import { localDay } from "../progress/log";
import type { useProgress } from "../progress/ProgressProvider";

export type PracticeKey = PracticeMode | "errors" | "listening" | `grammar-${GrammarModuleId}`;

export const MODES: readonly PracticeKey[] = ["smart", "personal", "errors", "listening"];
export const MODULES = Object.keys(GRAMMAR_MODULES).map((m) => `grammar-${m}` as PracticeKey);
const KEYS = [...MODES, ...MODULES];

export const isKey = (k: unknown): k is PracticeKey => KEYS.includes(k as PracticeKey);

const grammarEntry = (title: string, detail: string) => ({ title, detail, empty: "Aún no has practicado esto en las lecciones." });

export const PRACTICE: Record<PracticeKey, { title: string; detail: string; empty: string }> = {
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
  errors: {
    title: "Tus errores",
    detail: "La gramática que más fallas: practica frases con ella, empezando por lo que más se te resiste.",
    empty: "Aún no has fallado nada de gramática.",
  },
  listening: {
    title: "Práctica de escucha",
    detail: "Solo comprensión oral: escucha frases del barrio y elige o escribe lo que has oído.",
    empty: "Haz una lección con audio y aquí tendrás tu práctica de escucha. Si tienes la escucha desactivada en Ajustes, vuelve cuando la actives.",
  },
  "grammar-ergative": grammarEntry("Ergativo", "Quien hace la acción lleva -k: «Nik kafea nahi dut»."),
  "grammar-auxiliaries": grammarEntry("Auxiliares", "Nor, nor-nork, nor-nori y nor-nori-nork: «naiz», «dut», «zait», «diot»."),
  "grammar-cases": grammarEntry("Casos", "Dónde (-n), a dónde (-ra), de dónde (-tik), a quién (-ri), de quién (-ren)."),
  "grammar-word_order": grammarEntry("Orden de la frase", "Lo importante va justo antes del verbo."),
};

type Progress = Pick<ReturnType<typeof useProgress>, "srs" | "events">;

function focusOf(key: PracticeKey, events: Progress["events"]) {
  if (key === "errors") return new Map(mistakesByTag(events).map(({ tag, count }) => [tag, count]));
  if (key.startsWith("grammar-")) return grammarFocus(key.slice("grammar-".length) as GrammarModuleId);
  return undefined;
}

const LISTENING = new Set<string>(["listen_type", "listen_choose"]);

export function practiceFor(pack: Pack, { srs, events }: Progress, key: PracticeKey): PlannedExercise[] {
  const focus = focusOf(key, events);
  const reason = loadAnswers()?.reason;
  const playable = playableWith(sentenceAudio(pack));
  return practiceSession({
    units: pack.units,
    sentences: new Map(pack.sentences.map((s) => [s.id as string, s])),
    words: new Map(pack.words.map((w) => [w.id as string, w])),
    cards: srs,
    today: localDay(new Date()),
    weights: practiceWeights(key === "smart" ? "smart" : "personal", reason),
    // Con la escucha desactivada, `swap` cambia los de audio por escritos: la de escucha se queda vacía.
    keep: key === "listening" ? (e) => LISTENING.has(e.kind) && playable(e) : playable,
    swap: writtenInstead(skillsOff(loadSettings(), Date.now())),
    focus,
  });
}
