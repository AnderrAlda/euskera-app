// Avatar personalizable (roadmap P39): ropa y complementos de la vida vasca de hoy, sin disfraces típicos.
// Lo que se tiene sale de los gastos concedidos (`spend` con `avatar:<id>`); lo que se lleva, del último `outfit`.
import type { AvatarPiece, EventBody, ProgressEvent } from "./events";

export type AvatarSlot = "head" | "top" | "extra";
/** Lo que se lleva: una prenda por hueco. La cabeza y el complemento pueden ir vacíos; el torso, no. */
export type Outfit = { head: string | null; top: string; extra: string | null };

/** El catálogo, en el orden en que se enseña. `price` en monedas; 0 = se tiene desde el principio. */
export const AVATAR_PIECES = [
  { id: "txanoa", slot: "head", price: 0 },
  { id: "kapela", slot: "head", price: 30 },
  { id: "kaskoa", slot: "head", price: 60 },
  { id: "kamiseta", slot: "top", price: 0 },
  { id: "jertsea", slot: "top", price: 0 },
  { id: "euritakoa", slot: "top", price: 80 },
  { id: "neoprenoa", slot: "top", price: 120 },
  { id: "lepokoa", slot: "extra", price: 0 },
  { id: "betaurrekoak", slot: "extra", price: 40 },
  { id: "entzungailuak", slot: "extra", price: 70 },
] as const satisfies readonly { id: string; slot: AvatarSlot; price: number }[];

export type AvatarPieceId = (typeof AVATAR_PIECES)[number]["id"];

export const DEFAULT_OUTFIT: Outfit = { head: null, top: "kamiseta", extra: null };

const piece = (id: unknown) => AVATAR_PIECES.find((p) => p.id === id);

/** El gasto que registra la compra de una prenda, con el precio del catálogo. */
export const buyPiece = (id: AvatarPieceId): Extract<EventBody, { type: "spend" }> => ({
  type: "spend",
  item: `avatar:${id}` as AvatarPiece,
  coins: piece(id)!.price,
});

/** El evento de vestir al avatar. */
export const wear = (outfit: Outfit): Extract<EventBody, { type: "outfit" }> => ({ type: "outfit", wear: outfit });

type Spend = Extract<ProgressEvent, { type: "spend" }>;
type Wear = Extract<ProgressEvent, { type: "outfit" }>;

/**
 * Las prendas que se tienen (las gratis y las compradas; `bought` = gastos concedidos por `settleCoins`)
 * y lo que se lleva: el último `outfit` por instante (a igualdad, el de id mayor), quitando lo que no se tiene
 * o no va en ese hueco. Sin elección válida para un hueco, el de `DEFAULT_OUTFIT`.
 */
export function avatar(events: readonly ProgressEvent[], bought: readonly Spend[] = []) {
  const owned = new Set<string>(AVATAR_PIECES.filter((p) => p.price === 0).map((p) => p.id));
  for (const s of bought) if (s.item.startsWith("avatar:") && piece(s.item.slice(7))) owned.add(s.item.slice(7));

  let last: Wear | null = null;
  // Un `outfit` malformado (llegado así del servidor) no cuenta: no tapa a los anteriores.
  const valid = (e: ProgressEvent): e is Wear => e.type === "outfit" && typeof e.wear === "object" && e.wear !== null;
  for (const e of events) if (valid(e) && (!last || e.at > last.at || (e.at === last.at && e.id > last.id))) last = e;

  const pick = (slot: AvatarSlot) => {
    const id = last?.wear[slot];
    return owned.has(id as string) && piece(id)?.slot === slot ? (id as string) : DEFAULT_OUTFIT[slot];
  };
  const outfit: Outfit = { head: pick("head"), top: pick("top") ?? DEFAULT_OUTFIT.top, extra: pick("extra") };
  return { owned: owned as ReadonlySet<string>, outfit };
}
