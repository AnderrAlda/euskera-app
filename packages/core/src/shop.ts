// Tienda (roadmap P35): qué se vende, a qué precio y cuándo no se puede comprar. El saldo y el inventario salen de `derive`.
import type { EventBody, Instant, ShopItem } from "./events";
import { maxShields, RULES } from "./rewards";

/** Lo que vende la tienda, en el orden en que se enseña. El arreglo de racha llega con la racha perdida (P34). */
export const SHOP = (["lives_refill", "shield", "xp_boost"] as const).map((item) => ({ item, price: RULES.PRICES[item] }));

export type Wallet = { coins: number; lives: number; shields: number; boostUntil: Instant | null; streak?: number };

/** Por qué no se puede comprar: vidas llenas, protectores al máximo, potenciador activo o saldo insuficiente. */
export type ShopBlock = "full" | "max" | "active" | "coins";

/** `null` si se puede comprar. Lo que no hace falta se dice antes que la falta de saldo. */
export function shopBlock(w: Wallet, item: ShopItem): ShopBlock | null {
  if (item === "lives_refill" && w.lives >= RULES.MAX_LIVES) return "full";
  if (item === "shield" && w.shields >= maxShields(w.streak ?? 0)) return "max";
  if (item === "xp_boost" && w.boostUntil !== null) return "active";
  return w.coins < RULES.PRICES[item] ? "coins" : null;
}

/** El gasto que registra una compra, con el precio que vio el usuario. */
export const buy = (item: ShopItem): Extract<EventBody, { type: "spend" }> => ({ type: "spend", item, coins: RULES.PRICES[item] });

/** Cuándo cambia el estado derivado sin que llegue un evento: la próxima vida o el fin del potenciador. */
export function nextChangeAt(s: Pick<Wallet, "boostUntil"> & { nextLifeAt: Instant | null }): Instant | null {
  const due = [s.nextLifeAt, s.boostUntil].filter((t) => t !== null);
  return due.length ? (Math.min(...due) as Instant) : null;
}
