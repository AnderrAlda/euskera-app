// Supabase simulado con page.route (verify-web.sh exporta con EXPO_PUBLIC_SUPABASE_URL=<origen>/supabase).
import { expect, type Page } from "@playwright/test";

export const EMAIL = "ane@example.eus";
export const CODE = "123456";

export async function fakeAuth(page: Page) {
  const sent: string[] = [];
  await page.route("**/supabase/auth/v1/otp", async (route) => {
    const body = route.request().postDataJSON();
    sent.push(body.email);
    expect(body.create_user).toBe(true);
    await route.fulfill({ json: {} });
  });
  await page.route("**/supabase/auth/v1/verify", async (route) => {
    const { email, token, type } = route.request().postDataJSON();
    if (token !== CODE || type !== "email")
      return route.fulfill({ status: 403, json: { code: 403, error_code: "otp_expired", msg: "Token has expired or is invalid" } });
    await route.fulfill({
      json: {
        access_token: "e2e-access",
        token_type: "bearer",
        expires_in: 3600,
        refresh_token: "e2e-refresh",
        user: { id: "00000000-0000-4000-8000-000000000041", aud: "authenticated", email, app_metadata: {}, user_metadata: {}, created_at: "2026-12-10T00:00:00Z" },
      },
    });
  });
  // El cierre de sesión local avisa al servidor; no hace falta para la prueba.
  await page.route("**/supabase/auth/v1/logout**", (route) => route.fulfill({ status: 204 }));
  return sent;
}


/** Entra con la cuenta de prueba desde /cuenta (con fakeAuth ya puesto). */
export async function signIn(page: Page) {
  await page.goto("/cuenta");
  await page.getByTestId("email-input").fill(EMAIL);
  await page.getByTestId("send-code").click();
  await page.getByTestId("code-input").fill(CODE);
  await page.getByTestId("verify").click();
  await expect(page.getByTestId("signed-in")).toHaveText(`Has entrado como ${EMAIL}`);
}

type Row = { id: string; received_at: string; [k: string]: unknown };

/** La tabla progress_events de una cuenta, compartida entre los navegadores que la usen. `offline` corta la red. */
export function fakeProgressServer() {
  const rows: Row[] = [];
  let clock = Date.now();
  const server = {
    rows,
    offline: false,
    async attach(page: Page) {
      await page.route("**/supabase/rest/v1/progress_events**", async (route) => {
        if (server.offline) return route.abort("internetdisconnected");
        const req = route.request();
        const url = new URL(req.url());
        if (req.method() === "POST") {
          expect(url.searchParams.get("on_conflict")).toBe("user_id,id");
          expect(req.headers()["prefer"]).toContain("resolution=ignore-duplicates");
          for (const r of req.postDataJSON() as Row[])
            if (!rows.some((x) => x.id === r.id)) rows.push({ ...r, received_at: new Date((clock += 1)).toISOString() });
          return route.fulfill({ status: 201, body: "" });
        }
        const since = url.searchParams.get("received_at")?.replace(/^gte\./, "");
        const offset = Number(url.searchParams.get("offset") ?? 0);
        const limit = Number(url.searchParams.get("limit") ?? 1000);
        const page_ = rows.filter((r) => !since || r.received_at >= since).slice(offset, offset + limit);
        return route.fulfill({ json: page_ });
      });
    },
  };
  return server;
}
