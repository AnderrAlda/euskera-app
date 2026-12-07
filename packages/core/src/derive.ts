import { addDays, type LocalDay, type ProgressEvent } from "./events";
import { srs } from "./srs";

export function derive(log: readonly ProgressEvent[], today: LocalDay) {
  const events = [...new Map(log.map((e) => [e.id, e])).values()];
  const lessons = events.filter((e) => e.type === "lesson_done");
  const xp = lessons.reduce((sum, e) => sum + e.xp, 0);
  const lessonDays = new Set(lessons.map((e) => e.day));
  const streakEnd = lessonDays.has(today) ? today : addDays(today, -1);
  let streak = 0;
  for (let d = streakEnd; lessonDays.has(d); d = addDays(d, -1)) streak++;
  return { xp, streak, srs: srs(events) };
}
