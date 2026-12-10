// Logros y puntuación de nivel (roadmap P38). Las insignias se ganan por hitos acumulados del registro y no se
// pierden (la racha cuenta la mejor, no la actual). La puntuación resume el camino en bandas de 100 por nivel MCER.
import { Cefr } from "@euskera/schema";
import { addDays, type LocalDay, type ProgressEvent } from "./events";
import { isRequired, type LessonStatus } from "./path";

export type AchievementId = "lessons" | "perfect" | "streak" | "xp";
export type Tier = { at: number; name: string };

/** Nombres propios en euskera; `what` dice en castellano qué se cuenta. */
export const ACHIEVEMENTS: readonly { id: AchievementId; what: string; tiers: readonly Tier[] }[] = [
  { id: "lessons", what: "Lecciones terminadas", tiers: [{ at: 1, name: "Lehen urratsa" }, { at: 10, name: "Bidean" }, { at: 50, name: "Ibiltaria" }, { at: 100, name: "Mendizalea" }] },
  { id: "perfect", what: "Lecciones sin fallos", tiers: [{ at: 1, name: "Zuzen-zuzen" }, { at: 10, name: "Txukuna" }, { at: 50, name: "Zehatza" }] },
  { id: "streak", what: "Mejor racha en días", tiers: [{ at: 3, name: "Hiru egun" }, { at: 7, name: "Astebete" }, { at: 30, name: "Hilabete" }, { at: 100, name: "Ehun egun" }] },
  { id: "xp", what: "XP ganado", tiers: [{ at: 100, name: "Txinparta" }, { at: 500, name: "Txingarra" }, { at: 2000, name: "Sugarra" }, { at: 10000, name: "Su handia" }] },
];

/** `lessons` y `perfect` cuentan lecciones terminadas, repeticiones incluidas. */
export type AchievementStats = Record<"lessons" | "perfect" | "xp" | "bestStreak", number>;

export function achievements(s: AchievementStats) {
  const value: Record<AchievementId, number> = { lessons: s.lessons, perfect: s.perfect, streak: s.bestStreak, xp: s.xp };
  return ACHIEVEMENTS.map((a) => ({
    id: a.id,
    what: a.what,
    value: value[a.id],
    earned: a.tiers.filter((t) => value[a.id] >= t.at),
    next: a.tiers.find((t) => value[a.id] < t.at) ?? null,
  }));
}

export type Achievement = ReturnType<typeof achievements>[number];

/**
 * La serie más larga de días seguidos con alguna lección hasta `today`. No ve protectores ni arreglos: quien
 * llama toma el máximo con la racha viva, para que la mejor nunca sea menor que la actual.
 */
export function bestStreak(lessons: readonly Extract<ProgressEvent, { type: "lesson_done" }>[], today: LocalDay) {
  const days = [...new Set(lessons.map((l) => l.day))].filter((d) => d <= today).sort();
  let best = 0;
  let run = 0;
  days.forEach((d, i) => {
    run = i > 0 && addDays(days[i - 1], 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

export type PathLike = readonly { cefr: Cefr; units: readonly { lessons: readonly { kind: Parameters<typeof isRequired>[0]; status: LessonStatus }[] }[] }[];

/**
 * El nivel orientativo es el primero sin dominar (la misma convención que la prueba de nivel): el de la primera
 * sección con lecciones obligatorias sin hacer ni saltar, o sin unidades todavía. La prueba de nivel pone el suelo.
 * Puntuación = 100 × índice del nivel + el % de lo obligatorio cubierto en él; todo B2 cubierto = 400.
 */
export function levelScore(path: PathLike, placement: Cefr | null) {
  const levels = Cefr.options;
  const share = path.map((s) => {
    const required = s.units.flatMap((u) => u.lessons).filter((l) => isRequired(l.kind));
    const covered = required.filter((l) => l.status === "done" || l.status === "skipped").length;
    return { cefr: s.cefr, required: required.length, covered };
  });
  const first = share.findIndex((s) => s.required === 0 || s.covered < s.required);
  const at = Math.max(first === -1 ? levels.length : levels.indexOf(share[first].cefr), placement ? levels.indexOf(placement) : 0);
  if (at >= levels.length) return { score: 100 * levels.length, cefr: levels.at(-1)! };
  const s = share.find((x) => x.cefr === levels[at]);
  // Tope 99: con el suelo de la colocación en un nivel ya cubierto, la puntuación no invade la banda siguiente.
  const pct = s && s.required ? Math.min(99, Math.floor((100 * s.covered) / s.required)) : 0;
  return { score: 100 * at + pct, cefr: levels[at] };
}
