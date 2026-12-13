import { describe, expect, it } from "vitest";
import { AVATAR_PIECES, avatar, buyPiece, DEFAULT_OUTFIT, wear } from "./avatar";
import { derive } from "./derive";
import { eventId, instant, parseLocalDay, type EventBody, type ProgressEvent } from "./events";

const day = parseLocalDay("2026-12-13");
let n = 0;
const ev = (body: EventBody, at = ++n): ProgressEvent => ({ ...body, id: eventId(`e${at}`), day, at: instant(at) }) as ProgressEvent;
const coins = (k: number) => Array.from({ length: k }, () => ev({ type: "lesson_done", lesson: "proba", xp: 10, perfect: false, combo: 1 }));
const price = (id: string) => AVATAR_PIECES.find((p) => p.id === id)!.price;

describe("avatar (P39)", () => {
  it("el catálogo tiene prendas gratis y de pago en cada hueco, sin ids repetidos", () => {
    expect(new Set(AVATAR_PIECES.map((p) => p.id)).size).toBe(AVATAR_PIECES.length);
    for (const slot of ["head", "top", "extra"] as const) expect(AVATAR_PIECES.some((p) => p.slot === slot)).toBe(true);
    expect(AVATAR_PIECES.some((p) => p.price === 0)).toBe(true);
    expect(AVATAR_PIECES.some((p) => p.price > 0)).toBe(true);
  });

  it("sin eventos lleva la ropa por defecto y solo tiene lo gratis", () => {
    const a = avatar([]);
    expect(a.outfit).toEqual(DEFAULT_OUTFIT);
    expect([...a.owned].sort()).toEqual(AVATAR_PIECES.filter((p) => p.price === 0).map((p) => p.id).sort());
  });

  it("la última elección vale, una prenda por hueco", () => {
    const a = avatar([ev(wear({ top: "jertsea", head: "txanoa", extra: null })), ev(wear({ ...DEFAULT_OUTFIT, top: "jertsea" }))]);
    expect(a.outfit).toEqual({ ...DEFAULT_OUTFIT, top: "jertsea" });
  });

  it("una prenda de pago se compra con moneda y luego se puede llevar", () => {
    const events = [...coins(10), ev(buyPiece("betaurrekoak")), ev(wear({ ...DEFAULT_OUTFIT, extra: "betaurrekoak" }))];
    const d = derive(events, day, instant(10_000));
    expect(d.avatar.owned.has("betaurrekoak")).toBe(true);
    expect(d.avatar.outfit.extra).toBe("betaurrekoak");
    expect(d.coins).toBe(10 * 10 - price("betaurrekoak"));
    expect(d.lives).toBe(5);
  });

  it("sin saldo la compra se anula y la prenda no se lleva", () => {
    const d = derive([ev(buyPiece("neoprenoa")), ev(wear({ ...DEFAULT_OUTFIT, top: "neoprenoa" }))], day, instant(10_000));
    expect(d.avatar.owned.has("neoprenoa")).toBe(false);
    expect(d.avatar.outfit.top).toBe(DEFAULT_OUTFIT.top);
  });

  it("descarta prendas desconocidas, en otro hueco o de pago sin comprar", () => {
    const a = avatar([ev({ type: "outfit", wear: { head: "neoprenoa", top: "inventada", extra: "betaurrekoak" } })]);
    expect(a.outfit).toEqual(DEFAULT_OUTFIT);
  });

  it("un outfit malformado no tapa al último válido", () => {
    const bad = [{ type: "outfit", wear: null }, { type: "outfit", wear: "jertsea" }, { type: "outfit" }] as unknown as EventBody[];
    const a = avatar([ev(wear({ ...DEFAULT_OUTFIT, top: "jertsea" })), ...bad.map((b) => ev(b))]);
    expect(a.outfit).toEqual({ ...DEFAULT_OUTFIT, top: "jertsea" });
  });

  it("un reinicio quita lo comprado y lo elegido", () => {
    const events = [...coins(10), ev(buyPiece("betaurrekoak")), ev(wear({ ...DEFAULT_OUTFIT, extra: "betaurrekoak" })), ev({ type: "reset" })];
    const d = derive(events, day, instant(10_000));
    expect(d.avatar.owned.has("betaurrekoak")).toBe(false);
    expect(d.avatar.outfit).toEqual(DEFAULT_OUTFIT);
  });

  it("el orden de llegada no cambia el resultado (ADR 0005)", () => {
    const events = [ev(wear({ ...DEFAULT_OUTFIT, top: "jertsea" })), ev(wear({ ...DEFAULT_OUTFIT, head: "txanoa" }))];
    expect(avatar([...events].reverse()).outfit).toEqual(avatar(events).outfit);
  });

  it("comprar con el precio del catálogo", () => {
    expect(buyPiece("euritakoa")).toEqual({ type: "spend", item: "avatar:euritakoa", coins: price("euritakoa") });
  });
});
