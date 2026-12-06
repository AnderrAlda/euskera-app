// Estado derivado puro del ADR 0005: el mismo registro da el mismo estado en cualquier orden y con duplicados.
import { addDays, type LocalDay, type ProgressEvent } from "./events";

export function derive(log: readonly ProgressEvent[], today: LocalDay): { xp: number; streak: number } {
  const events = [...new Map(log.map((e) => [e.id, e])).values()];
  const xp = events.reduce((sum, e) => sum + e.xp, 0);
  const lessonDays = new Set(events.map((e) => e.day));
  // La racha no se pierde hasta que acaba el día: si hoy aún no hay lección, cuenta desde ayer.
  let streak = 0;
  for (let d = lessonDays.has(today) ? today : addDays(today, -1); lessonDays.has(d); d = addDays(d, -1)) streak++;
  return { xp, streak };
}
