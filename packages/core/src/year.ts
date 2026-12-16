// El resumen del año (P53): lo que se comparte en la imagen de fin de año. Usa las mismas reglas que `derive`.
import { economy } from "./derive";
import { addDays, counted, instant, type LocalDay, type ProgressEvent } from "./events";
import { dailyGoal, lessonXp, streak } from "./rewards";

export type YearSummary = { year: number; xp: number; lessons: number; days: number; words: number; bestStreak: number };

export function yearSummary(log: readonly ProgressEvent[], year: number, today: LocalDay): YearSummary {
  const events = counted(log);
  const inYear = (d: LocalDay) => d.startsWith(`${year}-`);
  const { items } = economy(events, log, today);
  const boosts = items("xp_boost");
  const allLessons = events.filter((e) => e.type === "lesson_done");
  const lessons = allLessons.filter((e) => inYear(e.day));
  const { met } = dailyGoal(allLessons, boosts, log.filter((e) => e.type === "goal"), today);
  // Como en la racha: un día guardado por un Aterkia o recuperado no la corta, pero no suma. Solo dentro del año.
  const { covered } = streak(met, items("shield"), items("streak_repair"), today);
  const practiced = events.filter((e) => (e.type === "lesson_done" || e.type === "practice_done") && inYear(e.day));
  const words = new Set(
    events.flatMap((e) => (e.type === "answer" && e.verdict !== "wrong" && inYear(e.day) ? e.words.map((w) => w.toLowerCase()) : [])),
  );
  return {
    year,
    // El instante solo decide hasta cuándo dura un multiplicador activo, que aquí no importa.
    xp: lessonXp(lessons, boosts, instant(0)).xp,
    lessons: lessons.length,
    days: new Set(practiced.map((e) => e.day)).size,
    words: words.size,
    bestStreak: longestRun(met, covered, inYear, today),
  };
}

/** La racha más larga del año: días seguidos con la meta cumplida, que los días cubiertos unen sin sumar. */
function longestRun(met: ReadonlySet<LocalDay>, covered: ReadonlySet<LocalDay>, inYear: (d: LocalDay) => boolean, today: LocalDay) {
  const days = [...new Set([...met, ...covered])].filter((d) => inYear(d) && d <= today).sort();
  let best = 0;
  let run = 0;
  days.forEach((d, i) => {
    if (i > 0 && addDays(days[i - 1], 1) !== d) run = 0;
    if (met.has(d)) best = Math.max(best, ++run);
  });
  return best;
}
