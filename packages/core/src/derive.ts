import { sinceReset, type Instant, type LocalDay, type ProgressEvent } from "./events";
import { achievements, bestStreak } from "./achievements";
import { chests } from "./chests";
import { lessonXp, lives, settleCoins, streak } from "./rewards";
import { quests } from "./quests";
import { srs } from "./srs";

/** Sin duplicados (por id) y desde el último reinicio: lo que cuenta del registro. */
export const counted = (log: readonly ProgressEvent[]) => sinceReset([...new Map(log.map((e) => [e.id, e])).values()]);

/** Monedas y objetos concedidos: solo cuentan los reclamos y cofres válidos. */
export function economy(events: readonly ProgressEvent[], today: LocalDay) {
  const { validClaims, ...questState } = quests(events, today);
  const { opened: chestsOpened, valid: validChests } = chests(events);
  const settled = settleCoins(
    events.filter((e) => (e.type !== "quest_claim" || validClaims.has(e.id)) && (e.type !== "chest_open" || validChests.has(e.id))),
  );
  return { questState, chestsOpened, ...settled };
}

export function derive(log: readonly ProgressEvent[], today: LocalDay, now: Instant) {
  const events = counted(log);
  const lessons = events.filter((e) => e.type === "lesson_done");
  const { questState, chestsOpened, coins, voided, items } = economy(events, today);
  const wrongs = events.filter((e) => e.type === "answer").filter((e) => e.verdict === "wrong");
  const earned = lessonXp(lessons, items("xp_boost"), now);
  const live = streak(lessons, items("shield"), items("streak_repair"), today);
  return {
    ...earned,
    ...live,
    coins,
    voided,
    chestsOpened,
    boosts: items("xp_boost"),
    ...lives(wrongs, items("lives_refill"), now),
    ...questState,
    srs: srs(events),
    lessonsDone: new Set(lessons.map((e) => e.lesson)) as ReadonlySet<string>,
    placement: latestPlacement(events),
    achievements: achievements({
      lessons: lessons.length,
      perfect: lessons.filter((l) => l.perfect).length,
      xp: earned.xp,
      bestStreak: Math.max(bestStreak(lessons, today), live.streak),
    }),
  };
}

/** La última prueba de nivel (por instante; a igualdad, la de id mayor, para no depender del orden del registro). */
function latestPlacement(events: readonly ProgressEvent[]) {
  let last: Extract<ProgressEvent, { type: "placement" }> | null = null;
  for (const e of events) if (e.type === "placement" && (!last || e.at > last.at || (e.at === last.at && e.id > last.id))) last = e;
  return last && { cefr: last.cefr, unit: last.unit };
}
