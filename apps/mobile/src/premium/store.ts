// La tienda de los planes (P66): qué se ofrece, comprar y restaurar. En el móvil la da RevenueCat (sus productos,
// precios y pruebas se crean en App Store Connect y Google Play Console); los precios nunca se escriben aquí.
// `sandboxStore` es la tienda de pruebas: la usa la web (donde no hay tienda) para ver y probar el paywall.
import { COIN_PACKS, type Entitlement, type PaidPlan } from "@euskera/core";

export type Offer = {
  id: string;
  plan: PaidPlan;
  period: "month" | "year";
  /** El precio ya formateado por la tienda, en la moneda del usuario. */
  price: string;
  trialDays: number | null;
  /** Se comparte con la familia (En familia de Apple, grupo familiar de Google Play). */
  family: boolean;
};

/** Un paquete de monedas (P68): un producto consumible de la tienda; cuántas monedas da lo dice `COIN_PACKS`. */
export type CoinOffer = { pack: (typeof COIN_PACKS)[number]["id"]; price: string };

export type Store = {
  /** true en la tienda de pruebas: la pantalla lo avisa. */
  sandbox: boolean;
  offers(): Promise<Offer[]>;
  /** El derecho tras comprar; null si se canceló la compra. */
  buy(offer: Offer): Promise<Entitlement | null>;
  /** El derecho de las compras ya hechas con esta cuenta de la tienda; null si no hay. */
  restore(): Promise<Entitlement | null>;
  coinOffers(): Promise<CoinOffer[]>;
  /** El id de la transacción de la tienda tras cobrar el paquete; null si se canceló la compra. */
  buyCoins(offer: CoinOffer): Promise<string | null>;
};

const DAY = 24 * 60 * 60 * 1000;
const EACH = { month: "cada mes", year: "cada año" } as const;
const PER = { month: "al mes", year: "al año" } as const;

/** Las condiciones de una oferta, sin letra pequeña: cuándo se cobra, cuánto y cada cuánto. */
export function offerTerms(o: Offer, nowMs: number): string {
  if (!o.trialDays) return `${o.price} ${PER[o.period]}. Se renueva ${EACH[o.period]} hasta que canceles.`;
  const charge = new Date(nowMs + o.trialDays * DAY).toLocaleDateString("es", { day: "numeric", month: "long" });
  return `${o.trialDays} días gratis. Hoy no pagas nada; si no cancelas antes del ${charge}, ese día se cobran ${o.price} y luego ${EACH[o.period]}.`;
}

/** Ofertas de la tienda de pruebas. Los precios son de ejemplo: los reales los pone la tienda. */
const SANDBOX_OFFERS: Offer[] = [
  { id: "premium_month", plan: "premium", period: "month", price: "4,99 €", trialDays: 7, family: false },
  { id: "premium_year", plan: "premium", period: "year", price: "39,99 €", trialDays: 7, family: false },
  { id: "premium_family_year", plan: "premium", period: "year", price: "59,99 €", trialDays: null, family: true },
  { id: "premium_ia_month", plan: "premium_ia", period: "month", price: "9,99 €", trialDays: null, family: false },
  { id: "premium_ia_year", plan: "premium_ia", period: "year", price: "79,99 €", trialDays: null, family: false },
];

const SANDBOX_COIN_PRICES: Record<CoinOffer["pack"], string> = { coins_small: "1,99 €", coins_medium: "4,99 €", coins_large: "9,99 €" };

export function sandboxStore(now: () => number = Date.now): Store {
  let bought: Entitlement | null = null;
  let sale = 0;
  return {
    sandbox: true,
    offers: async () => SANDBOX_OFFERS,
    buy: async (o) => {
      const days = o.trialDays ?? (o.period === "month" ? 30 : 365);
      bought = { plan: o.plan, expiresAt: new Date(now() + days * DAY).toISOString(), trial: o.trialDays !== null, willRenew: true, family: o.family };
      return bought;
    },
    restore: async () => bought,
    coinOffers: async () => COIN_PACKS.map((p) => ({ pack: p.id, price: SANDBOX_COIN_PRICES[p.id] })),
    // Sin `crypto.randomUUID` (no lo hay en Hermes): el instante, un contador y algo de azar bastan para no repetirse.
    buyCoins: async () => `sandbox-${now()}-${++sale}-${Math.random().toString(36).slice(2, 10)}`,
  };
}
