// El derecho premium en el dispositivo (P66). La tienda (RevenueCat) y la base (`subscriptions`, que escribe su
// webhook) dicen si hay premium; aquí se guarda la última respuesta para usarla sin red. Como los ajustes, va a
// localStorage (ver ../device.ts): no es progreso ni va al registro de eventos.
import { activePlan, type Entitlement, type PaidPlan, type Plan } from "@euskera/core";
import { useState, useSyncExternalStore } from "react";
import { deviceStorage, type KeyValue } from "../device";

const KEY = "euskera.premium.v1";
const PLANS: readonly string[] = ["premium", "premium_ia"] satisfies PaidPlan[];
let session: { ent: Entitlement | null } | null = null;
const listeners = new Set<() => void>();

const validDate = (v: unknown): v is string | null => v === null || (typeof v === "string" && Number.isFinite(Date.parse(v)));

function entitlement(o: Record<string, unknown>, expiresAt: unknown): Entitlement | null {
  if (!PLANS.includes(o.plan as string) || !validDate(expiresAt)) return null;
  return {
    plan: o.plan as PaidPlan,
    expiresAt: expiresAt === null ? null : new Date(expiresAt).toISOString(),
    trial: o.trial === true,
    willRenew: (o.willRenew ?? o.will_renew) === true,
    family: o.family === true,
  };
}

export function parseEntitlement(raw: string | null): Entitlement | null {
  try {
    const v: unknown = JSON.parse(raw ?? "null");
    return typeof v === "object" && v !== null ? entitlement(v as Record<string, unknown>, (v as Record<string, unknown>).expiresAt) : null;
  } catch {
    return null;
  }
}

/** Una fila de `subscriptions` (la de la propia cuenta, por RLS). */
export type SubscriptionRow = { plan: string; expires_at: string | null; trial: boolean; will_renew: boolean; family: boolean };
export const fromRow = (row: SubscriptionRow): Entitlement | null => entitlement(row, row.expires_at);

export function loadEntitlement(storage: KeyValue | undefined = deviceStorage()): Entitlement | null {
  if (session) return session.ent;
  try {
    session = { ent: parseEntitlement(storage?.getItem(KEY) ?? null) };
  } catch {
    session = { ent: null };
  }
  return session.ent;
}

/** Guarda el derecho (null = sin premium). Devuelve si quedó en el dispositivo; si no, vale para esta sesión. */
export function saveEntitlement(ent: Entitlement | null, storage: KeyValue | undefined = deviceStorage()): boolean {
  session = { ent };
  let saved = false;
  try {
    if (ent) storage?.setItem(KEY, JSON.stringify(ent));
    else storage?.removeItem(KEY);
    saved = storage !== undefined;
  } catch {
    // ver `session`
  }
  for (const l of listeners) l();
  return saved;
}

const OWNER_KEY = "euskera.premium.owner.v1";

/**
 * Ata la caché a la cuenta (null = sin sesión): si entra otra cuenta o se cierra la sesión, el premium guardado se olvida
 * y la nueva lo recupera de la base o al restaurar. La primera vez adopta lo que hubiera.
 */
export function claimEntitlement(owner: string | null, storage: KeyValue | undefined = deviceStorage()): void {
  const me = owner ?? "";
  let before: string | null;
  try {
    before = storage?.getItem(OWNER_KEY) ?? null;
    if (before === me) return;
    storage?.setItem(OWNER_KEY, me);
  } catch {
    return;
  }
  if (before !== null) saveEntitlement(null, storage);
}

/** Solo para tests. */
export const resetEntitlementSession = () => {
  session = null;
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** El derecho guardado (el mismo objeto mientras no cambie). En el render estático de web, ninguno. */
export const useEntitlement = () => useSyncExternalStore(subscribe, () => loadEntitlement(), () => null);

/** El plan que vale ahora, con la hora de cuando se monta la pantalla (una lección no lo pierde a medias). */
export function usePlan(): Plan {
  const [now] = useState(Date.now);
  return activePlan(useEntitlement(), now);
}
