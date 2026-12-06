import { addDays, type LocalDay, type ProgressEvent } from "./events";

export function derive(log: readonly ProgressEvent[], today: LocalDay): { xp: number; streak: number } {
  const events = [...new Map(log.map((e) => [e.id, e])).values()];
  const xp = events.reduce((sum, e) => sum + e.xp, 0);
  const lessonDays = new Set(events.map((e) => e.day));
  const streakEnd = lessonDays.has(today) ? today : addDays(today, -1);
  let streak = 0;
  for (let d = streakEnd; lessonDays.has(d); d = addDays(d, -1)) streak++;
  return { xp, streak };
}
