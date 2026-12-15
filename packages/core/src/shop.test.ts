import { describe, expect, it } from "vitest";
import { instant } from "./events";
import { RULES } from "./rewards";
import { buy, nextChangeAt, SHOP, shopBlock } from "./shop";

const full = { coins: 1000, lives: RULES.MAX_LIVES, shields: 0, boostUntil: null, streak: 0 };

describe("tienda", () => {
  it("vende vidas, protectores y potenciadores, cada uno con su precio de RULES", () => {
    expect(SHOP).toEqual([
      { item: "lives_refill", price: RULES.PRICES.lives_refill },
      { item: "shield", price: RULES.PRICES.shield },
      { item: "xp_boost", price: RULES.PRICES.xp_boost },
    ]);
  });

  it("la compra es un gasto con el precio congelado en el evento", () => {
    expect(buy("shield")).toEqual({ type: "spend", item: "shield", coins: RULES.PRICES.shield });
  });

  it("no se compra sin saldo suficiente; con el precio justo, sí", () => {
    const state = { ...full, lives: 0, coins: RULES.PRICES.lives_refill - 1 };
    expect(shopBlock(state, "lives_refill")).toBe("coins");
    expect(shopBlock({ ...state, coins: RULES.PRICES.lives_refill }, "lives_refill")).toBeNull();
  });

  it("no se recargan las vidas llenas", () => {
    expect(shopBlock(full, "lives_refill")).toBe("full");
    expect(shopBlock({ ...full, lives: RULES.MAX_LIVES - 1 }, "lives_refill")).toBeNull();
  });

  it("los protectores tienen un máximo", () => {
    expect(shopBlock({ ...full, shields: RULES.MAX_SHIELDS - 1 }, "shield")).toBeNull();
    expect(shopBlock({ ...full, shields: RULES.MAX_SHIELDS }, "shield")).toBe("max");
    // El club de racha larga deja llevar uno más.
    expect(shopBlock({ ...full, shields: RULES.MAX_SHIELDS, streak: RULES.CLUB_DAYS - 1 }, "shield")).toBe("max");
    expect(shopBlock({ ...full, shields: RULES.MAX_SHIELDS, streak: RULES.CLUB_DAYS }, "shield")).not.toBe("max");
    expect(shopBlock({ ...full, shields: RULES.CLUB_MAX_SHIELDS, streak: RULES.CLUB_DAYS }, "shield")).toBe("max");
  });

  it("los potenciadores no se acumulan: no se vende otro con uno activo", () => {
    expect(shopBlock(full, "xp_boost")).toBeNull();
    expect(shopBlock({ ...full, boostUntil: instant(1) }, "xp_boost")).toBe("active");
  });

  it("lo que ya no hace falta se dice antes que la falta de saldo", () => {
    expect(shopBlock({ ...full, coins: 0 }, "lives_refill")).toBe("full");
  });
});

describe("nextChangeAt", () => {
  it("es el primero de la próxima vida y el fin del potenciador; sin ninguno, null", () => {
    expect(nextChangeAt({ nextLifeAt: null, boostUntil: null })).toBeNull();
    expect(nextChangeAt({ nextLifeAt: instant(500), boostUntil: null })).toBe(500);
    expect(nextChangeAt({ nextLifeAt: instant(500), boostUntil: instant(200) })).toBe(200);
    expect(nextChangeAt({ nextLifeAt: null, boostUntil: instant(200) })).toBe(200);
  });
});
