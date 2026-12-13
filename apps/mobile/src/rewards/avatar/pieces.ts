// Nombres de las prendas del avatar (P39): en euskera, con su traducción. El catálogo y los precios están en @euskera/core.
import type { AvatarPieceId, AvatarSlot } from "@euskera/core";

export const PIECES: Record<AvatarPieceId, { eu: string; es: string }> = {
  txanoa: { eu: "Txanoa", es: "gorro de lana" },
  kapela: { eu: "Kapela", es: "gorra" },
  kaskoa: { eu: "Kaskoa", es: "casco de bici" },
  kamiseta: { eu: "Kamiseta", es: "camiseta" },
  jertsea: { eu: "Jertsea", es: "jersey" },
  euritakoa: { eu: "Euritakoa", es: "chubasquero" },
  neoprenoa: { eu: "Neoprenoa", es: "neopreno de surf" },
  lepokoa: { eu: "Lepokoa", es: "bufanda" },
  betaurrekoak: { eu: "Eguzkitako betaurrekoak", es: "gafas de sol" },
  entzungailuak: { eu: "Entzungailuak", es: "auriculares" },
};

export const SLOTS: { slot: AvatarSlot; title: string; none: string | null }[] = [
  { slot: "head", title: "Cabeza", none: "Sin nada en la cabeza" },
  { slot: "top", title: "Ropa", none: null },
  { slot: "extra", title: "Complemento", none: "Sin complemento" },
];

export const pieceName = (id: string) => PIECES[id as AvatarPieceId]?.eu ?? id;
