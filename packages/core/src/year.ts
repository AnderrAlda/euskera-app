// El resumen del año (P53): lo que se comparte en la imagen de fin de año. Usa las mismas reglas que `derive`.
import { bestStreak } from "./achievements";
import { economy } from "./derive";
import { counted, instant, type LocalDay, type ProgressEvent } from "./events";
import { dailyGoal, lessonXp } from "./rewards";

export type YearSummary = { year: number; xp: number; lessons: number; days: number; words: number; bestStreak: number };

export function yearSummary(log: readonly ProgressEvent[], year: number, today: LocalDay): YearSummary {
  const events = counted(log);
  const inYear = (d: LocalDay) => d.startsWith(`${year}-`);
  const boosts = economy(events, today).items("xp_boost");
  const allLessons = events.filter((e) => e.type === "lesson_done");
  const lessons = allLessons.filter((e) => inYear(e.day));
  const { met } = dailyGoal(allLessons, boosts, log.filter((e) => e.type === "goal"), today);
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
    bestStreak: bestStreak([...met].filter(inYear), today),
  };
}
