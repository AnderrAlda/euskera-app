// Webhook de RevenueCat (roadmap P66, ADR 0002). RevenueCat llama aquí en cada cambio de una suscripción.
// No lleva sesión de usuario (verify_jwt = false en config.jsonc): se autentica con la cabecera Authorization que se
// configura en el panel de RevenueCat, igual al secreto REVENUECAT_WEBHOOK_AUTH. Sin ese secreto no acepta nada.
// La traducción del evento es pura y está probada en packages/core (`subscriptionChanges`); aquí solo se guarda.
// Las compras del entorno de pruebas de la tienda solo se aplican con REVENUECAT_SANDBOX=true (un proyecto de pruebas).
// Pendiente (necesita la clave REST de RevenueCat): en una transferencia, dar el derecho a la cuenta que lo recibe.
import { timingSafeEqual } from "node:crypto";
import { createClient } from "npm:@supabase/supabase-js@2";
import { subscriptionChanges } from "../_shared/core.js";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function sameSecret(given: string, expected: string): Promise<boolean> {
  const digest = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return timingSafeEqual(await digest(given), await digest(expected));
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Solo POST" }, 405);
  const secret = Deno.env.get("REVENUECAT_WEBHOOK_AUTH");
  if (!secret) return json({ error: "Webhook sin configurar" }, 503);
  if (!(await sameSecret(req.headers.get("Authorization") ?? "", secret))) return json({ error: "No autorizado" }, 401);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ error: "JSON no válido" }, 400);
  }
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    let applied = 0;
    for (const c of subscriptionChanges(body, { sandbox: Deno.env.get("REVENUECAT_SANDBOX") === "true" })) {
      const { data, error } = await db.rpc("apply_subscription", {
        p_user: c.user,
        p_plan: c.plan,
        p_expires_at: c.expiresAt,
        p_trial: c.trial,
        p_will_renew: c.willRenew,
        p_family: c.family,
        p_event_at: new Date(c.eventAt).toISOString(),
      });
      if (error) throw error;
      if (data) applied++;
      else console.warn("revenuecat: no aplicado (evento antiguo o usuario sin perfil)", c.user);
    }
    // 200 también si no había nada que aplicar: RevenueCat reintenta los que no reciben 200.
    return json({ applied });
  } catch (e) {
    console.error("revenuecat", e);
    return json({ error: "Error al guardar" }, 500);
  }
});
