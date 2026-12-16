import { COIN_PACKS } from "@euskera/core";
import { describe, expect, it } from "vitest";
import { claimEntitlement, fromRow, loadEntitlement, parseEntitlement, resetEntitlementSession, saveEntitlement } from "./entitlement";
import { offerTerms, sandboxStore, type Offer } from "./store";

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const NOW = Date.parse("2026-12-16T10:00:00Z");

describe("caché del derecho premium", () => {
  it("se guarda en el dispositivo y se lee sin red", () => {
    resetEntitlementSession();
    const kv = memory();
    const ent = { plan: "premium" as const, expiresAt: "2027-01-16T10:00:00.000Z", trial: true, willRenew: true, family: false };
    expect(saveEntitlement(ent, kv)).toBe(true);
    resetEntitlementSession();
    expect(loadEntitlement(kv)).toEqual(ent);
  });

  it("no pasa de una cuenta a otra: al cambiar de cuenta o cerrar sesión se olvida", () => {
    resetEntitlementSession();
    const kv = memory();
    const ent = { plan: "premium" as const, expiresAt: null, trial: false, willRenew: true, family: false };
    saveEntitlement(ent, kv);
    claimEntitlement("ane", kv); // la primera vez se queda con lo guardado
    expect(loadEntitlement(kv)).toEqual(ent);
    claimEntitlement("ane", kv);
    expect(loadEntitlement(kv)).toEqual(ent);
    claimEntitlement(null, kv); // cierra sesión
    expect(loadEntitlement(kv)).toBeNull();
    saveEntitlement(ent, kv);
    claimEntitlement("jon", kv); // entra otra cuenta
    expect(loadEntitlement(kv)).toBeNull();
  });

  it("lo que no se entiende es no tener premium", () => {
    expect(parseEntitlement(null)).toBeNull();
    expect(parseEntitlement("{")).toBeNull();
    expect(parseEntitlement(JSON.stringify({ plan: "oro", expiresAt: null }))).toBeNull();
    expect(parseEntitlement(JSON.stringify({ plan: "premium", expiresAt: 5 }))).toBeNull();
    expect(parseEntitlement(JSON.stringify({ plan: "premium_ia", expiresAt: null }))).toEqual({
      plan: "premium_ia", expiresAt: null, trial: false, willRenew: false, family: false,
    });
  });

  it("traduce la fila de la base", () => {
    expect(fromRow({ plan: "premium_ia", expires_at: "2027-01-16T10:00:00+00:00", trial: false, will_renew: true, family: true })).toEqual({
      plan: "premium_ia", expiresAt: "2027-01-16T10:00:00.000Z", trial: false, willRenew: true, family: true,
    });
    expect(fromRow({ plan: "x", expires_at: null, trial: false, will_renew: false, family: false })).toBeNull();
  });
});

describe("condiciones de una oferta", () => {
  const offer = (over: Partial<Offer> = {}): Offer => ({ id: "m", plan: "premium", period: "month", price: "4,99 €", trialDays: 7, family: false, ...over });

  it("con prueba: hoy no se paga y se dice qué día empieza a cobrarse", () => {
    expect(offerTerms(offer(), NOW)).toBe("7 días gratis. Hoy no pagas nada; si no cancelas antes del 23 de diciembre, ese día se cobran 4,99 € y luego cada mes.");
  });

  it("sin prueba: el precio y cada cuánto", () => {
    expect(offerTerms(offer({ trialDays: null, period: "year", price: "39,99 €" }), NOW)).toBe("39,99 € al año. Se renueva cada año hasta que canceles.");
  });

  it("la tienda de pruebas da el plan comprado, con la prueba si la tiene", async () => {
    const store = sandboxStore(() => NOW);
    const offers = await store.offers();
    expect(new Set(offers.map((o) => o.plan))).toEqual(new Set(["premium", "premium_ia"]));
    expect(offers.some((o) => o.family)).toBe(true);
    const trial = offers.find((o) => o.trialDays)!;
    expect(await store.buy(trial)).toMatchObject({ plan: trial.plan, trial: true, willRenew: true, expiresAt: new Date(NOW + trial.trialDays! * 86_400_000).toISOString() });
    expect(await store.restore()).toMatchObject({ plan: trial.plan });
  });
});

describe("paquetes de monedas en la tienda de pruebas (P68)", () => {
  it("ofrece los paquetes del catálogo con su precio de ejemplo", async () => {
    const offers = await sandboxStore(() => NOW).coinOffers();
    expect(offers.map((o) => o.pack)).toEqual(COIN_PACKS.map((p) => p.id));
    for (const o of offers) expect(o.price).toMatch(/€$/);
  });

  it("cada compra devuelve una transacción distinta, que es la que hace única la compra en el registro", async () => {
    const store = sandboxStore(() => NOW);
    const [o] = await store.coinOffers();
    const a = await store.buyCoins(o!);
    const b = await store.buyCoins(o!);
    expect(a).toBeTruthy();
    expect(b).toBeTruthy();
    expect(a).not.toBe(b);
  });
});
