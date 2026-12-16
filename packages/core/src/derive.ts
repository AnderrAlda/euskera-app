import { counted, type Instant, type LocalDay, type ProgressEvent } from "./events";
import { achievements, bestStreak } from "./achievements";
import { avatar } from "./avatar";
import { chests } from "./chests";
import { dailyGoal, lessonXp, lives, settleCoins, streak, streakMilestone } from "./rewards";
import { quests } from "./quests";
import { srs } from "./srs";

export function derive(log: readonly ProgressEvent[], today: LocalDay, now: Instant) {
  const events = counted(log);
  const lessons = events.filter((e) => e.type === "lesson_done");
  const { questState, chestsOpened, coins, voided, items, granted } = economy(events, log, today);
  const wrongs = events.filter((e) => e.type === "answer").filter((e) => e.verdict === "wrong");
  const earned = lessonXp(lessons, items("xp_boost"), now);
  // La meta es una preferencia: sobrevive a un reinicio, así que se lee del registro entero.
  const goals = log.filter((e) => e.type === "goal");
  const { goal, todayXp, met } = dailyGoal(lessons, items("xp_boost"), goals, today);
  const { covered, ...live } = streak(met, items("shield"), items("streak_repair"), today);
  return {
    ...earned,
    ...live,
    goal,
    todayXp,
    practicedDays: met,
    coveredDays: covered,
    milestone: streakMilestone(live.streak, met, today),
    coins,
    voided,
    chestsOpened,
    boosts: items("xp_boost"),
    ...lives(wrongs, items("lives_refill"), events.filter((e) => e.type === "practice_done"), now),
    ...questState,
    srs: srs(events),
    lessonsDone: new Set(lessons.map((e) => e.lesson)) as ReadonlySet<string>,
    placement: latestPlacement(events),
    avatar: avatar(events, granted),
    achievements: achievements({
      lessons: lessons.length,
      perfect: lessons.filter((l) => l.perfect).length,
      xp: earned.xp,
      bestStreak: Math.max(bestStreak(met, today), live.streak),
    }),
  };
}

/**
 * Las monedas y lo comprado, contando solo las misiones y los cofres válidos. `events` es `counted(log)`.
 * Lo pagado con dinero (P68) sobrevive a un reinicio, como la meta: las compras se leen del registro entero
 * (`settleCoins` cuenta cada transacción una vez, aunque se repita).
 */
export function economy(events: readonly ProgressEvent[], log: readonly ProgressEvent[], today: LocalDay) {
  const { validClaims, ...questState } = quests(events, today);
  const { opened: chestsOpened, valid: validChests } = chests(events);
  const settled = settleCoins([
    ...events.filter(
      (e) => e.type !== "coin_purchase" && (e.type !== "quest_claim" || validClaims.has(e.id)) && (e.type !== "chest_open" || validChests.has(e.id)),
    ),
    ...log.filter((e) => e.type === "coin_purchase"),
  ]);
  return { ...settled, questState, chestsOpened };
}

/** La última prueba de nivel (por instante; a igualdad, la de id mayor, para no depender del orden del registro). */
function latestPlacement(events: readonly ProgressEvent[]) {
  let last: Extract<ProgressEvent, { type: "placement" }> | null = null;
  for (const e of events) if (e.type === "placement" && (!last || e.at > last.at || (e.at === last.at && e.id > last.id))) last = e;
  return last && { cefr: last.cefr, unit: last.unit };
}
