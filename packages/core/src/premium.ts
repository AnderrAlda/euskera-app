// Planes premium (roadmap P66, ADR 0002). RevenueCat gestiona las compras y avisa por webhook; la función edge
// `revenuecat` traduce cada evento con `subscriptionChanges` y guarda una fila por usuario en `subscriptions`.
// El evento ya trae la caducidad del derecho: no se lleva la cuenta de la suscripción, se copia su estado.
// Los eventos pueden llegar repetidos o desordenados: la base solo aplica uno más reciente (`eventAt`) que el guardado.

import type { EventBody } from "./events";

export type Plan = "free" | "premium" | "premium_ia";
export type PaidPlan = Exclude<Plan, "free">;

/** El derecho premium tal como lo guardan la base y la caché del dispositivo. `expiresAt` null = no caduca. */
export type Entitlement = { plan: PaidPlan; expiresAt: string | null; trial: boolean; willRenew: boolean; family: boolean };
export type SubscriptionChange = Entitlement & { user: string; eventAt: number };

/** Lo que da cada plan. La explicación de los errores no está aquí: es gratis para todos. */
export const PLAN_FEATURES = {
  free: { unlimitedLives: false, noAds: false, unlimitedPractice: false, aiConversation: false, aiCall: false },
  premium: { unlimitedLives: true, noAds: true, unlimitedPractice: true, aiConversation: false, aiCall: false },
  premium_ia: { unlimitedLives: true, noAds: true, unlimitedPractice: true, aiConversation: true, aiCall: true },
} as const satisfies Record<Plan, Record<string, boolean>>;

/** Identificadores de los derechos («entitlements») en RevenueCat, del mejor al peor. */
const ENTITLEMENTS: readonly PaidPlan[] = ["premium_ia", "premium"];
/** Eventos tras los que la suscripción ya no se renueva sola (pero dura hasta su caducidad). */
const NO_RENEW = new Set(["CANCELLATION", "EXPIRATION", "BILLING_ISSUE", "SUBSCRIPTION_PAUSED", "NON_RENEWING_PURCHASE"]);
const IGNORED = new Set(["TEST", "INVOICE_ISSUANCE", "VIRTUAL_CURRENCY_TRANSACTION", "SUBSCRIBER_ALIAS"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isUser = (id: unknown): id is string => typeof id === "string" && UUID.test(id);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const iso = (ms: number) => new Date(ms).toISOString();

/** El usuario de Supabase del evento: la app identifica a RevenueCat con el id de la cuenta (uuid). */
function userOf(e: Record<string, unknown>): string | null {
  for (const id of [e.app_user_id, e.original_app_user_id, ...strings(e.aliases)]) if (isUser(id)) return id;
  return null;
}

/**
 * Qué filas de `subscriptions` cambia un webhook de RevenueCat. Lo que no entiende lo ignora (lista vacía).
 * Las compras del entorno de pruebas de la tienda son gratis: solo cuentan con `sandbox: true` (un proyecto de pruebas).
 */
export function subscriptionChanges(body: unknown, { sandbox = false }: { sandbox?: boolean } = {}): SubscriptionChange[] {
  const e = (body as { event?: unknown } | null)?.event;
  if (typeof e !== "object" || e === null) return [];
  const ev = e as Record<string, unknown>;
  const type = typeof ev.type === "string" ? ev.type : "";
  const eventAt = ev.event_timestamp_ms;
  if (!type || IGNORED.has(type) || typeof eventAt !== "number" || !Number.isFinite(eventAt)) return [];
  if (ev.environment !== "PRODUCTION" && !(sandbox && ev.environment === "SANDBOX")) return [];

  const ids = [...strings(ev.entitlement_ids), ...strings([ev.entitlement_id])];
  const plan = ENTITLEMENTS.find((p) => ids.includes(p));
  if (!plan) return [];
  const base = { plan, trial: ev.period_type === "TRIAL", family: ev.is_family_share === true, eventAt };

  // Al transferir las compras a otra cuenta, la de antes lo pierde ya; la nueva lo recibe con su propio evento o al restaurar.
  if (type === "TRANSFER") {
    return strings(ev.transferred_from).filter(isUser).map((user) => ({ ...base, user, expiresAt: iso(eventAt), trial: false, willRenew: false }));
  }

  const user = userOf(ev);
  if (!user) return [];
  const exp = ev.expiration_at_ms;
  const willRenew = !NO_RENEW.has(type);
  // Sin fecha solo no caduca una compra única; en otro evento, falta un dato: o se pierde ya, o no se aplica.
  let expiresAt = typeof exp === "number" && Number.isFinite(exp) ? iso(exp) : type === "NON_RENEWING_PURCHASE" ? null : willRenew ? undefined : iso(eventAt);
  if (expiresAt === undefined) return [];
  // Un reembolso desde atención al cliente llega como cancelación: el derecho se pierde en ese momento.
  if (type === "CANCELLATION" && ev.cancel_reason === "CUSTOMER_SUPPORT") expiresAt = iso(eventAt);
  return [{ ...base, user, expiresAt, willRenew }];
}

/** El plan que vale ahora según el derecho guardado. */
export function activePlan(ent: Entitlement | null | undefined, nowMs: number): Plan {
  if (!ent) return "free";
  if (ent.expiresAt === null) return ent.plan;
  const until = Date.parse(ent.expiresAt);
  return Number.isFinite(until) && until > nowMs ? ent.plan : "free";
}

/**
 * Paquetes de monedas (P68): cuántas da cada producto de la tienda. El precio en dinero lo pone la tienda y nunca se
 * escribe aquí. Los grandes dan algo más por moneda, y lo dicen (`bonus`): una lección da 10 monedas.
 */
export const COIN_PACKS = [
  { id: "coins_small", coins: 200, bonus: 0 },
  { id: "coins_medium", coins: 550, bonus: 50 },
  { id: "coins_large", coins: 1200, bonus: 200 },
] as const satisfies readonly { id: string; coins: number; bonus: number }[];

/** El evento de una compra de monedas ya cobrada por la tienda. Un paquete que no existe es un error. */
export function coinPurchase(pack: string, transaction: string): Extract<EventBody, { type: "coin_purchase" }> {
  const p = COIN_PACKS.find((c) => c.id === pack);
  if (!p) throw new Error(`paquete de monedas desconocido: ${pack}`);
  if (!transaction) throw new Error("compra de monedas sin transacción");
  return { type: "coin_purchase", pack, coins: p.coins, transaction };
}
