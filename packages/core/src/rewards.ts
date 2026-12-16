// Recompensas del registro (roadmap P33): monedas, XP, vidas y racha. Todos los números están en RULES.
import { lessonChest } from "./chests";
import { addDays, instant, type EventId, type Instant, type LocalDay, type ProgressEvent, type ShopItem } from "./events";

export const RULES = {
  MAX_LIVES: 5,
  LIFE_REGEN_MS: 5 * 3_600_000,
  PRACTICE_LIVES: 1, // vidas que devuelve una sesión de práctica terminada
  LESSON_XP: 10, // XP base de una lección terminada (va en el evento lesson_done)
  LESSON_COINS: 10,
  PERFECT_XP: 5,
  PERFECT_COINS: 5,
  // De mayor a menor: cuenta el primer umbral que alcanza la combo.
  COMBO_XP: [
    { combo: 10, xp: 5 },
    { combo: 5, xp: 2 },
  ],
  BOOST_MS: 15 * 60_000,
  BOOST_MULTIPLIER: 2,
  REPAIR_MAX_GAP_DAYS: 3,
  // Precios de la tienda en monedas; una lección da LESSON_COINS (y PERFECT_COINS más si es perfecta).
  PRICES: { lives_refill: 50, shield: 100, xp_boost: 40, streak_repair: 150 },
  MAX_SHIELDS: 2,
  // Meta diaria (P34): XP por cada minuto elegido en el onboarding. Sin evento `goal`, la de 5 minutos (una lección).
  GOAL_XP_PER_MINUTE: 2,
  DEFAULT_GOAL_XP: 10,
  STREAK_MILESTONES: [7, 30, 100, 365],
  // Club de racha larga: desde CLUB_DAYS días de racha se pueden llevar CLUB_MAX_SHIELDS protectores.
  CLUB_DAYS: 30,
  CLUB_MAX_SHIELDS: 3,
} as const;

/** El XP de la meta diaria para los minutos elegidos. */
export const goalXp = (minutes: number) => minutes * RULES.GOAL_XP_PER_MINUTE;

/**
 * La meta que hay que registrar desde los minutos del onboarding, o null: solo si el registro aún no tiene ninguna
 * (cuenta nueva o anterior a P34) y no es la de por defecto. Luego solo la cambian los ajustes.
 */
export function onboardingGoal(minutes: number | null, log: readonly ProgressEvent[]) {
  if (minutes === null || log.some((e) => e.type === "goal")) return null;
  const xp = goalXp(minutes);
  return xp === RULES.DEFAULT_GOAL_XP ? null : xp;
}

type Lesson = Extract<ProgressEvent, { type: "lesson_done" }>;
type Spend = Extract<ProgressEvent, { type: "spend" }>;
type Answer = Extract<ProgressEvent, { type: "answer" }>;
type PracticeDone = Extract<ProgressEvent, { type: "practice_done" }>;
type Goal = Extract<ProgressEvent, { type: "goal" }>;
type Dated = { day: LocalDay };

const byTime = (a: ProgressEvent, b: ProgressEvent) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
// Orden canónico del ADR 0005: el mismo en todos los dispositivos, sea cual sea el orden de llegada.
const canonical = (a: ProgressEvent, b: ProgressEvent) => (a.day < b.day ? -1 : a.day > b.day ? 1 : byTime(a, b));

/**
 * Un gasto que dejaría el saldo negativo se anula: no descuenta ni concede el objeto.
 * Los reclamos de misiones y los cofres que lleguen aquí suman su premio: quien llama deja fuera los no válidos.
 * Una lección perfecta suma además su cofre.
 */
export function settleCoins(events: readonly ProgressEvent[]) {
  let coins = 0;
  const granted: Spend[] = [];
  const voided: EventId[] = [];
  const paid = new Set<string>();
  for (const e of events.filter((e) => e.type === "lesson_done" || e.type === "spend" || e.type === "quest_claim" || e.type === "chest_open" || e.type === "coin_purchase").sort(canonical)) {
    if (e.type === "lesson_done") coins += RULES.LESSON_COINS + (e.perfect ? RULES.PERFECT_COINS : 0) + (lessonChest(e) ?? 0);
    else if (e.type === "quest_claim" || e.type === "chest_open") coins += e.coins;
    else if (e.type === "coin_purchase") {
      // Sin transacción (un evento mal formado) la clave es el propio evento: no se funde con otros.
      const key = e.transaction ? `t:${e.transaction}` : `id:${e.id}`;
      if (!paid.has(key)) coins += e.coins;
      paid.add(key);
    }
    else if (e.coins > coins) voided.push(e.id);
    else {
      coins -= e.coins;
      granted.push(e);
    }
  }
  const items = (item: ShopItem) => granted.filter((s) => s.item === item);
  return { coins, voided, items, granted };
}

const comboXp = (combo: number) => RULES.COMBO_XP.find((t) => combo >= t.combo)?.xp ?? 0;

/** El desglose de lo que da una lección, para el resumen; `boosted` si terminó con el potenciador activo. */
export function lessonReward(l: Pick<Lesson, "xp" | "perfect" | "combo">, boosted: boolean) {
  const perfect = l.perfect ? RULES.PERFECT_XP : 0;
  const combo = comboXp(l.combo);
  const multiplier = boosted ? RULES.BOOST_MULTIPLIER : 1;
  return {
    base: l.xp,
    perfect,
    combo,
    multiplier,
    xp: (l.xp + perfect + combo) * multiplier,
    coins: RULES.LESSON_COINS + (l.perfect ? RULES.PERFECT_COINS : 0),
  };
}

/** Si una lección terminada en `at` cae dentro de la ventana de algún potenciador. */
export const isBoosted = (at: Instant, boosts: readonly Spend[]) => boosts.some((b) => b.at <= at && at < b.at + RULES.BOOST_MS);

/** Los potenciadores no se acumulan: dentro de una o varias ventanas, el XP se multiplica una vez. */
export function lessonXp(lessons: readonly Lesson[], boosts: readonly Spend[], now: Instant) {
  const xp = lessons.reduce((sum, l) => sum + lessonReward(l, isBoosted(l.at, boosts)).xp, 0);
  const end = Math.max(...boosts.map((b) => b.at + RULES.BOOST_MS));
  return { xp, boostUntil: end > now ? instant(end) : null };
}

/**
 * Cada fallo de lección cuesta una vida (los de práctica, no); se recupera una por cada LIFE_REGEN_MS completo,
 * una práctica terminada devuelve PRACTICE_LIVES y una recarga las llena.
 */
export function lives(wrongs: readonly Answer[], refills: readonly Spend[], practices: readonly PracticeDone[], now: Instant) {
  let lives: number = RULES.MAX_LIVES;
  let since = 0;
  const regenerate = (at: number) => {
    if (lives < RULES.MAX_LIVES) {
      const periods = Math.max(0, Math.floor((at - since) / RULES.LIFE_REGEN_MS));
      lives = Math.min(RULES.MAX_LIVES, lives + periods);
      since += periods * RULES.LIFE_REGEN_MS;
    }
    if (lives === RULES.MAX_LIVES) since = at;
  };
  for (const e of [...wrongs.filter((w) => !w.practice), ...refills, ...practices].sort(byTime)) {
    regenerate(e.at);
    if (e.type === "spend") lives = RULES.MAX_LIVES;
    else if (e.type === "practice_done") lives = Math.min(RULES.MAX_LIVES, lives + RULES.PRACTICE_LIVES);
    else lives = Math.max(0, lives - 1);
  }
  regenerate(now);
  return { lives, nextLifeAt: lives < RULES.MAX_LIVES ? instant(since + RULES.LIFE_REGEN_MS) : null };
}

/**
 * La meta de cada día es la del último evento `goal` de ese día o anterior (orden canónico): cambiarla hoy no
 * reescribe los días pasados. `met` son los días hasta hoy en los que el XP acumulado llegó a la meta en vigor
 * en ese momento: subir la meta después de cumplirla no le quita el día a la racha.
 */
export function dailyGoal(lessons: readonly Lesson[], boosts: readonly Spend[], goals: readonly Goal[], today: LocalDay) {
  const changes = goals.filter((g) => Number.isInteger(g.xp) && g.xp > 0).sort(canonical);
  const goalOn = (d: LocalDay) => changes.reduce((xp, g) => (g.day <= d ? g.xp : xp), RULES.DEFAULT_GOAL_XP as number);
  const xpByDay = new Map<LocalDay, number>();
  for (const l of lessons) xpByDay.set(l.day, (xpByDay.get(l.day) ?? 0) + lessonReward(l, isBoosted(l.at, boosts)).xp);
  const met = new Set<LocalDay>();
  for (const [d, xp] of xpByDay) {
    if (d > today) continue;
    const changed = changes.filter((g) => g.day === d);
    if (!changed.length) {
      if (xp >= goalOn(d)) met.add(d);
      continue;
    }
    // El día en que cambió la meta se recorre en orden: cuenta si el XP acumulado llegó a la meta en vigor entonces.
    let goal = goalOn(addDays(d, -1));
    let sum = 0;
    for (const e of [...lessons.filter((l) => l.day === d), ...changed].sort(byTime)) {
      if (e.type === "goal") goal = e.xp;
      else sum += lessonReward(e, isBoosted(e.at, boosts)).xp;
      if (sum > 0 && sum >= goal) met.add(d);
    }
  }
  return { goal: goalOn(today), todayXp: xpByDay.get(today) ?? 0, met: met as ReadonlySet<LocalDay> };
}

/**
 * Cuentan los días que cumplen la meta (`met`). Un día cubierto (por un arreglo o un protector) mantiene la racha
 * sin sumar. Hoy nunca necesita cubrirse porque aún no ha terminado. `covered` son los días cubiertos, para el
 * calendario; `repairable`, la racha que devolvería un arreglo comprado hoy (0 si no hay nada que recuperar).
 */
export function streak(met: ReadonlySet<LocalDay>, shields: readonly Dated[], repairs: readonly Dated[], today: LocalDay) {
  const live = countStreak(met, shields, repairs, today);
  const repaired = live.streak > 0 ? live : countStreak(met, shields, [...repairs, { day: today }], today);
  return { ...live, repairable: repaired.streak > live.streak ? repaired.streak : 0 };
}

function countStreak(met: ReadonlySet<LocalDay>, shields: readonly Dated[], repairs: readonly Dated[], today: LocalDay) {
  const metDays = new Set([...met].filter((d) => d <= today));
  const covered = new Set<LocalDay>();

  // Un arreglo el día R cubre el hueco justo antes de R si es corto y lo precede un día con la meta cumplida.
  for (const { day } of repairs) {
    const gap: LocalDay[] = [];
    let d = addDays(day, -1);
    for (; !metDays.has(d) && gap.length <= RULES.REPAIR_MAX_GAP_DAYS; d = addDays(d, -1)) gap.push(d);
    if (metDays.has(d) && gap.length <= RULES.REPAIR_MAX_GAP_DAYS) for (const g of gap) covered.add(g);
  }

  // Un protector se gasta solo en un día sin meta mientras la racha sigue viva, si ya se tenía ese día.
  let used = 0;
  const first = [...metDays].sort()[0];
  if (first) {
    let alive = false;
    for (let d = first; d < today; d = addDays(d, 1)) {
      if (metDays.has(d)) alive = true;
      else if (!alive || covered.has(d)) continue;
      else if (shields.filter((s) => s.day <= d).length > used) {
        used++;
        covered.add(d);
      } else alive = false;
    }
  }

  let count = 0;
  for (let d = metDays.has(today) ? today : addDays(today, -1); metDays.has(d) || covered.has(d); d = addDays(d, -1))
    if (metDays.has(d)) count++;
  return { streak: count, shields: shields.length - used, covered: covered as ReadonlySet<LocalDay> };
}

/** El hito de racha que se celebra hoy: la racha llega justo hoy a 7, 30, 100 o 365 días. */
export const streakMilestone = (streak: number, met: ReadonlySet<LocalDay>, today: LocalDay) =>
  met.has(today) && (RULES.STREAK_MILESTONES as readonly number[]).includes(streak) ? streak : null;

/** Cuántos protectores se pueden llevar: más en el club de racha larga. */
export const maxShields = (streak: number) => (streak >= RULES.CLUB_DAYS ? RULES.CLUB_MAX_SHIELDS : RULES.MAX_SHIELDS);
