// Generado por scripts/build-functions.mjs desde packages/core. No editar a mano.
// packages/core/src/events.ts
function sinceReset(events) {
  let last = null;
  for (const e of events) if (e.type === "reset" && (!last || after(e, last))) last = e;
  return last ? events.filter((e) => after(e, last)) : events;
}
var counted = (log) => sinceReset([...new Map(log.map((e) => [e.id, e])).values()]);
var after = (a, b) => a.at > b.at || a.at === b.at && a.id > b.id;
var instant = (ms) => ms;
var addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

// packages/core/src/rewards.ts
var RULES = {
  MAX_LIVES: 5,
  LIFE_REGEN_MS: 5 * 36e5,
  PRACTICE_LIVES: 1,
  // vidas que devuelve una sesión de práctica terminada
  LESSON_XP: 10,
  // XP base de una lección terminada (va en el evento lesson_done)
  LESSON_COINS: 10,
  PERFECT_XP: 5,
  PERFECT_COINS: 5,
  // De mayor a menor: cuenta el primer umbral que alcanza la combo.
  COMBO_XP: [
    { combo: 10, xp: 5 },
    { combo: 5, xp: 2 }
  ],
  BOOST_MS: 15 * 6e4,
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
  CLUB_MAX_SHIELDS: 3
};
var comboXp = (combo) => RULES.COMBO_XP.find((t) => combo >= t.combo)?.xp ?? 0;
function lessonReward(l, boosted) {
  const perfect = l.perfect ? RULES.PERFECT_XP : 0;
  const combo = comboXp(l.combo);
  const multiplier = boosted ? RULES.BOOST_MULTIPLIER : 1;
  return {
    base: l.xp,
    perfect,
    combo,
    multiplier,
    xp: (l.xp + perfect + combo) * multiplier,
    coins: RULES.LESSON_COINS + (l.perfect ? RULES.PERFECT_COINS : 0)
  };
}
var isBoosted = (at, boosts) => boosts.some((b) => b.at <= at && at < b.at + RULES.BOOST_MS);
function lessonXp(lessons, boosts, now) {
  const xp = lessons.reduce((sum, l) => sum + lessonReward(l, isBoosted(l.at, boosts)).xp, 0);
  const end = Math.max(...boosts.map((b) => b.at + RULES.BOOST_MS));
  return { xp, boostUntil: end > now ? instant(end) : null };
}

// packages/core/src/leagues.ts
var LEAGUE_RULES = {
  GROUP_SIZE: 30,
  /** Las ligas normales van de 0 a TIERS - 2; la última (TIERS - 1) es el torneo de élite. */
  TIERS: 7,
  PROMOTE: 7,
  /** Desde la liga más alta solo suben al torneo los primeros. */
  ELITE_PROMOTE: 3,
  DEMOTE: 5,
  /** Tope contra eventos fabricados: más lecciones al día no suman en la liga. */
  MAX_LESSONS_PER_DAY: 40
};
var ELITE_TIER = LEAGUE_RULES.TIERS - 1;
function weekOf(day) {
  const weekday = (/* @__PURE__ */ new Date(`${day}T00:00:00Z`)).getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
}
function weeklyXp(log, week) {
  const events = counted(log);
  const end = addDays(week, 6);
  const perDay = /* @__PURE__ */ new Map();
  const lessons = events.filter((e) => e.type === "lesson_done" && e.day >= week && e.day <= end).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)).filter((l) => perDay.set(l.day, (perDay.get(l.day) ?? 0) + 1).get(l.day) <= LEAGUE_RULES.MAX_LESSONS_PER_DAY).map((l) => ({ ...l, xp: bounded(l.xp, RULES.LESSON_XP), perfect: l.perfect === true, combo: bounded(l.combo, 1e3) }));
  const boosts = events.filter((e) => e.type === "spend" && e.item === "xp_boost");
  return lessonXp(lessons, boosts, instant(0)).xp;
}
var bounded = (v, max) => typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0;
var rankGroup = (group) => [...group].sort((a, b) => b.xp - a.xp || (a.user < b.user ? -1 : a.user > b.user ? 1 : 0)).map((s, i) => ({ ...s, rank: i + 1 }));
function settleGroup(group, tier) {
  const { PROMOTE, ELITE_PROMOTE, DEMOTE } = LEAGUE_RULES;
  const up = tier >= ELITE_TIER ? 0 : tier === ELITE_TIER - 1 ? ELITE_PROMOTE : PROMOTE;
  const ranked = rankGroup(group);
  const lastSafe = Math.max(ranked.length - DEMOTE, PROMOTE);
  return ranked.map((r) => {
    const next = r.rank <= up && r.xp > 0 ? tier + 1 : tier > 0 && (r.rank > lastSafe || r.xp === 0) ? tier - 1 : tier;
    return { ...r, next };
  });
}

// packages/core/src/premium.ts
var ENTITLEMENTS = ["premium_ia", "premium"];
var NO_RENEW = /* @__PURE__ */ new Set(["CANCELLATION", "EXPIRATION", "BILLING_ISSUE", "SUBSCRIPTION_PAUSED", "NON_RENEWING_PURCHASE"]);
var IGNORED = /* @__PURE__ */ new Set(["TEST", "INVOICE_ISSUANCE", "VIRTUAL_CURRENCY_TRANSACTION", "SUBSCRIBER_ALIAS"]);
var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
var isUser = (id) => typeof id === "string" && UUID.test(id);
var strings = (v) => Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
var iso = (ms) => new Date(ms).toISOString();
function userOf(e) {
  for (const id of [e.app_user_id, e.original_app_user_id, ...strings(e.aliases)]) if (isUser(id)) return id;
  return null;
}
function subscriptionChanges(body, { sandbox = false } = {}) {
  const e = body?.event;
  if (typeof e !== "object" || e === null) return [];
  const ev = e;
  const type = typeof ev.type === "string" ? ev.type : "";
  const eventAt = ev.event_timestamp_ms;
  if (!type || IGNORED.has(type) || typeof eventAt !== "number" || !Number.isFinite(eventAt)) return [];
  if (ev.environment !== "PRODUCTION" && !(sandbox && ev.environment === "SANDBOX")) return [];
  const ids = [...strings(ev.entitlement_ids), ...strings([ev.entitlement_id])];
  const plan = ENTITLEMENTS.find((p) => ids.includes(p));
  if (!plan) return [];
  const base = { plan, trial: ev.period_type === "TRIAL", family: ev.is_family_share === true, eventAt };
  if (type === "TRANSFER") {
    return strings(ev.transferred_from).filter(isUser).map((user2) => ({ ...base, user: user2, expiresAt: iso(eventAt), trial: false, willRenew: false }));
  }
  const user = userOf(ev);
  if (!user) return [];
  const exp = ev.expiration_at_ms;
  const willRenew = !NO_RENEW.has(type);
  let expiresAt = typeof exp === "number" && Number.isFinite(exp) ? iso(exp) : type === "NON_RENEWING_PURCHASE" ? null : willRenew ? void 0 : iso(eventAt);
  if (expiresAt === void 0) return [];
  if (type === "CANCELLATION" && ev.cancel_reason === "CUSTOMER_SUPPORT") expiresAt = iso(eventAt);
  return [{ ...base, user, expiresAt, willRenew }];
}
export {
  ELITE_TIER,
  LEAGUE_RULES,
  addDays,
  rankGroup,
  settleGroup,
  subscriptionChanges,
  weekOf,
  weeklyXp
};
