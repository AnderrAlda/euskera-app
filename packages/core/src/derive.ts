import type { Instant, LocalDay, ProgressEvent } from "./events";
import { lessonXp, lives, settleCoins, streak } from "./rewards";
import { srs } from "./srs";

export function derive(log: readonly ProgressEvent[], today: LocalDay, now: Instant) {
  const events = [...new Map(log.map((e) => [e.id, e])).values()];
  const lessons = events.filter((e) => e.type === "lesson_done");
  const { coins, voided, items } = settleCoins(events);
  const wrongs = events.filter((e) => e.type === "answer").filter((e) => e.verdict === "wrong");
  return {
    ...lessonXp(lessons, items("xp_boost"), now),
    ...streak(lessons, items("shield"), items("streak_repair"), today),
    coins,
    voided,
    ...lives(wrongs, items("lives_refill"), now),
    srs: srs(events),
    lessonsDone: new Set(lessons.map((e) => e.lesson)) as ReadonlySet<string>,
  };
}
