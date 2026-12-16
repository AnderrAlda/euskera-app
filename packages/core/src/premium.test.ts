import { describe, expect, it } from "vitest";
import { activePlan, PLAN_FEATURES, subscriptionChanges, type Entitlement } from "./premium";

// Eventos con la forma de los webhooks de RevenueCat (https://www.revenuecat.com/docs/integrations/webhooks/event-types-and-fields).
const ANE = "8f0c1c2e-4b1a-4c55-9d2e-1f7a3b9c0d11";
const MIKEL = "2b7e1d4a-9c3f-4e88-a1b2-c3d4e5f60718";
const T = Date.parse("2026-12-16T10:00:00Z");
const DAY = 24 * 60 * 60 * 1000;

const event = (over: Record<string, unknown>) => ({
  api_version: "1.0",
  event: {
    id: "CD489E0E-5D0B-4A6A-9F6C-1C4F2E0B9A11",
    type: "INITIAL_PURCHASE",
    app_user_id: ANE,
    original_app_user_id: ANE,
    aliases: [ANE],
    product_id: "eus_premium_month",
    entitlement_ids: ["premium"],
    period_type: "NORMAL",
    purchased_at_ms: T,
    expiration_at_ms: T + 30 * DAY,
    event_timestamp_ms: T,
    environment: "PRODUCTION",
    store: "APP_STORE",
    is_family_share: false,
    ...over,
  },
});

describe("subscriptionChanges", () => {
  it("una compra con prueba gratuita da premium hasta que acaba la prueba", () => {
    const changes = subscriptionChanges(event({ period_type: "TRIAL", expiration_at_ms: T + 7 * DAY }));
    expect(changes).toEqual([
      { user: ANE, plan: "premium", expiresAt: new Date(T + 7 * DAY).toISOString(), trial: true, willRenew: true, family: false, eventAt: T },
    ]);
  });

  it("el plan con IA gana al premium si el evento trae los dos derechos", () => {
    const [change] = subscriptionChanges(event({ entitlement_ids: ["premium", "premium_ia"], product_id: "eus_premium_ia_year" }));
    expect(change.plan).toBe("premium_ia");
  });

  it("acepta el campo antiguo entitlement_id", () => {
    const [change] = subscriptionChanges(event({ entitlement_ids: undefined, entitlement_id: "premium_ia" }));
    expect(change.plan).toBe("premium_ia");
  });

  it("renovar alarga la fecha; cancelar la mantiene pero ya no se renueva", () => {
    expect(subscriptionChanges(event({ type: "RENEWAL", expiration_at_ms: T + 60 * DAY }))[0]).toMatchObject({
      expiresAt: new Date(T + 60 * DAY).toISOString(),
      willRenew: true,
    });
    expect(subscriptionChanges(event({ type: "CANCELLATION", cancel_reason: "UNSUBSCRIBE" }))[0]).toMatchObject({
      plan: "premium",
      expiresAt: new Date(T + 30 * DAY).toISOString(),
      willRenew: false,
    });
    expect(subscriptionChanges(event({ type: "UNCANCELLATION" }))[0].willRenew).toBe(true);
  });

  it("un reembolso quita el premium desde ese momento", () => {
    const [change] = subscriptionChanges(event({ type: "CANCELLATION", cancel_reason: "CUSTOMER_SUPPORT", event_timestamp_ms: T + DAY }));
    expect(change).toMatchObject({ expiresAt: new Date(T + DAY).toISOString(), willRenew: false });
  });

  it("la expiración y el problema de cobro no se renuevan", () => {
    expect(subscriptionChanges(event({ type: "EXPIRATION", expiration_at_ms: T }))[0]).toMatchObject({ willRenew: false });
    expect(subscriptionChanges(event({ type: "BILLING_ISSUE" }))[0]).toMatchObject({ willRenew: false });
    expect(subscriptionChanges(event({ type: "SUBSCRIPTION_PAUSED" }))[0]).toMatchObject({ willRenew: false });
  });

  it("el plan familiar llega a cada miembro con su propio usuario", () => {
    const [change] = subscriptionChanges(event({ app_user_id: MIKEL, original_app_user_id: MIKEL, aliases: [MIKEL], is_family_share: true }));
    expect(change).toMatchObject({ user: MIKEL, family: true, plan: "premium" });
  });

  it("una compra sin caducidad (de por vida) no tiene fecha", () => {
    const [change] = subscriptionChanges(event({ type: "NON_RENEWING_PURCHASE", expiration_at_ms: null }));
    expect(change).toMatchObject({ expiresAt: null, willRenew: false });
  });

  it("una transferencia quita el premium a quien lo tenía", () => {
    const changes = subscriptionChanges(event({ type: "TRANSFER", transferred_from: [ANE, "$RCAnonymousID:abc"], transferred_to: [MIKEL] }));
    expect(changes).toEqual([
      { user: ANE, plan: "premium", expiresAt: new Date(T).toISOString(), trial: false, willRenew: false, family: false, eventAt: T },
    ]);
  });

  it("si el usuario es anónimo usa el alias con cuenta", () => {
    const [change] = subscriptionChanges(event({ app_user_id: "$RCAnonymousID:abc", original_app_user_id: "$RCAnonymousID:abc", aliases: ["$RCAnonymousID:abc", ANE] }));
    expect(change.user).toBe(ANE);
  });

  it("las compras del entorno de pruebas solo cuentan si se piden", () => {
    const body = event({ environment: "SANDBOX" });
    expect(subscriptionChanges(body)).toEqual([]);
    expect(subscriptionChanges(body, { sandbox: true })).toHaveLength(1);
    expect(subscriptionChanges(event({ environment: undefined }))).toEqual([]);
  });

  it("si falta la caducidad no da premium para siempre", () => {
    expect(subscriptionChanges(event({ type: "EXPIRATION", expiration_at_ms: undefined }))[0]).toMatchObject({ expiresAt: new Date(T).toISOString(), willRenew: false });
    expect(subscriptionChanges(event({ type: "RENEWAL", expiration_at_ms: null }))).toEqual([]);
  });

  it("ignora la prueba del panel, los usuarios sin cuenta, lo que no es premium y lo malformado", () => {
    expect(subscriptionChanges(event({ type: "TEST" }))).toEqual([]);
    expect(subscriptionChanges(event({ app_user_id: "$RCAnonymousID:abc", original_app_user_id: "x", aliases: [] }))).toEqual([]);
    expect(subscriptionChanges(event({ entitlement_ids: ["monedas"] }))).toEqual([]);
    expect(subscriptionChanges(event({ entitlement_ids: null }))).toEqual([]);
    expect(subscriptionChanges(event({ event_timestamp_ms: "ayer" }))).toEqual([]);
    expect(subscriptionChanges({})).toEqual([]);
    expect(subscriptionChanges(null)).toEqual([]);
  });
});

describe("activePlan", () => {
  const ent = (over: Partial<Entitlement> = {}): Entitlement => ({
    plan: "premium", expiresAt: new Date(T + DAY).toISOString(), trial: false, willRenew: true, family: false, ...over,
  });

  it("vale hasta la fecha de caducidad", () => {
    expect(activePlan(ent(), T)).toBe("premium");
    expect(activePlan(ent(), T + 2 * DAY)).toBe("free");
    expect(activePlan(ent({ expiresAt: null }), T + 999 * DAY)).toBe("premium");
    expect(activePlan(null, T)).toBe("free");
  });

  it("una fecha rota no da premium", () => {
    expect(activePlan(ent({ expiresAt: "nunca" }), T)).toBe("free");
  });
});

describe("PLAN_FEATURES", () => {
  it("la explicación de errores no depende del plan; la IA solo va en su plan", () => {
    expect(PLAN_FEATURES.free).toMatchObject({ unlimitedLives: false, aiConversation: false });
    expect(PLAN_FEATURES.premium).toMatchObject({ unlimitedLives: true, noAds: true, unlimitedPractice: true, aiConversation: false, aiCall: false });
    expect(PLAN_FEATURES.premium_ia).toMatchObject({ unlimitedLives: true, aiConversation: true, aiCall: true });
    for (const f of Object.values(PLAN_FEATURES)) expect(f).not.toHaveProperty("explanations");
  });
});
