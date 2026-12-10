// Felicitar a los amigos (roadmap P50): Ane, que sigue a Jon, le felicita por su racha y Jon lo ve en sus amigos.
// Dos navegadores con un Supabase simulado compartido; quién puede felicitar a quién lo prueban
// supabase/tests/cheers.test.sql y src/social/cheers.live.test.ts.
import { devices, expect, test, type Page, type Route } from "@playwright/test";
import { fakeAuth, fakeProgressServer, signIn } from "./fakeSupabase";
import { skipOnboarding } from "./onboarded";

const ANE = "00000000-0000-4000-8000-000000000041";
const JON = "00000000-0000-4000-8000-000000000042";
const blank = { avatar: null, streak: 0, xp: 0, cefr: null, level_score: null, badges: [] as string[], reason: null };
const profiles: Record<string, Record<string, unknown>> = {
  [ANE]: { ...blank, id: ANE, display_name: "Ane" },
  [JON]: { ...blank, id: JON, display_name: "Jon", streak: 8, xp: 410, badges: ["Txinparta"] },
};
type Cheer = { sender: string; recipient: string; gesture: string; occasion: string; created_at: string };

async function fakeServer(page: Page, me: string, cheers: Cheer[]) {
  const one = (route: Route, rows: unknown[]) =>
    (route.request().headers()["accept"] ?? "").includes("vnd.pgrst.object") ? route.fulfill({ json: rows[0] ?? null }) : route.fulfill({ json: rows });
  const eq = (route: Route, key: string) => new URL(route.request().url()).searchParams.get(key)?.match(/^eq\.(.+)/)?.[1];
  await page.route("**/supabase/rest/v1/profiles**", (route) =>
    route.request().method() === "PATCH" ? route.fulfill({ status: 204, body: "" }) : one(route, [profiles[eq(route, "id") ?? ""]].filter(Boolean)),
  );
  await page.route("**/supabase/rest/v1/rpc/my_invite_code", (route) => route.fulfill({ json: "codigo000000" }));
  // Ane sigue a Jon; Jon no sigue a nadie.
  await page.route("**/supabase/rest/v1/follows**", (route) => route.fulfill({ json: me === ANE ? [{ profile: profiles[JON] }] : [] }));
  await page.route("**/supabase/rest/v1/cheers**", async (route) => {
    const req = route.request();
    if (req.method() === "POST") {
      const body = req.postDataJSON();
      if (cheers.some((c) => c.sender === me && c.recipient === body.recipient && c.occasion === body.occasion))
        return route.fulfill({ status: 409, json: { code: "23505", message: "duplicate key" } });
      cheers.push({ sender: me, ...body, created_at: new Date().toISOString() });
      return route.fulfill({ status: 201, body: "" });
    }
    if (req.method() === "DELETE") {
      const [r, snd, o] = [eq(route, "recipient"), eq(route, "sender"), eq(route, "occasion")];
      cheers.splice(cheers.findIndex((c) => c.recipient === r && c.sender === snd && c.occasion === o), 1);
      return route.fulfill({ status: 204, body: "" });
    }
    const sender = eq(route, "sender");
    if (sender) return route.fulfill({ json: cheers.filter((c) => c.sender === sender).map(({ recipient, occasion }) => ({ recipient, occasion })) });
    const recipient = eq(route, "recipient");
    const sel = ({ sender: s, gesture, occasion, created_at }: Cheer) => ({ gesture, occasion, created_at, sender: { id: s, display_name: profiles[s].display_name, avatar: null } });
    return route.fulfill({ json: cheers.filter((c) => c.recipient === recipient).reverse().map(sel) });
  });
}

async function open(page: Page, me: string, cheers: Cheer[]) {
  await skipOnboarding(page);
  await fakeAuth(page, me);
  await fakeProgressServer().attach(page);
  await fakeServer(page, me, cheers);
  await signIn(page);
  await page.goto("/amigos");
}

const shot = (page: Page, name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });

test("Ane felicita a Jon por su racha y Jon recibe la felicitación y puede quitarla", async ({ page, browser, baseURL }) => {
  const cheers: Cheer[] = [];
  await open(page, ANE, cheers);
  await expect(page.getByTestId(`occasion-${JON}`)).toHaveText("Jon ha conseguido su racha de 7 días. Felicítale:");
  await page.getByTestId(`cheer-${JON}-zorionak`).click();
  await expect(page.getByTestId(`cheered-${JON}`)).toHaveText("Has felicitado a Jon por su racha de 7 días: 🎉 Zorionak!");
  expect(cheers).toMatchObject([{ sender: ANE, recipient: JON, gesture: "zorionak", occasion: "racha:7" }]);
  // Luego toca el siguiente logro; la racha ya felicitada no vuelve aunque recargue.
  await expect(page.getByTestId(`occasion-${JON}`)).toHaveText("Jon ha conseguido la insignia Txinparta. Felicítale:");
  await shot(page, "p50-ane-felicita");
  await page.reload();
  await expect(page.getByTestId(`occasion-${JON}`)).toHaveText("Jon ha conseguido la insignia Txinparta. Felicítale:");
  await page.getByTestId(`cheer-${JON}-aupa`).click();
  await expect(page.getByTestId(`occasion-${JON}`)).toHaveCount(0);
  await expect(page.getByTestId("cheers-received")).toHaveCount(0);

  const other = await browser.newContext({ ...devices["iPhone 15"], baseURL });
  const jon = await other.newPage();
  await open(jon, JON, cheers);
  await expect(jon.getByTestId("cheer-received-0")).toHaveText("Ane te dice 💪 Aupa! por la insignia Txinparta.");
  await expect(jon.getByTestId("cheer-received-1")).toHaveText("Ane te dice 🎉 Zorionak! por tu racha de 7 días.");
  await shot(jon, "p50-jon-recibe");
  // Jon puede quitar una.
  await jon.getByTestId("dismiss-cheer-0").click();
  await expect(jon.getByTestId("cheer-received-0")).toHaveText("Ane te dice 🎉 Zorionak! por tu racha de 7 días.");
  await expect(jon.getByTestId("cheer-received-1")).toHaveCount(0);
  expect(cheers.map((c) => c.occasion)).toEqual(["racha:7"]);
  await other.close();
});
