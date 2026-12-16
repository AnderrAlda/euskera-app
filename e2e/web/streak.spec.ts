// Meta diaria y racha (P34): con un registro sembrado de 7 días seguidos (bajado del servidor al entrar), el camino
// enseña la barra de la meta del día y la celebración de 7 días, y /racha el calendario con los días practicados.
import { expect, test, type Page } from "@playwright/test";
import { fakeAuth, fakeProgressServer, signIn } from "./fakeSupabase";
import { skipOnboarding } from "./onboarded";

const shot = (page: Page, name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });

/** El día local de hace `n` días, como lo escribe el registro («2026-12-15»). */
function localDay(n: number) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const lessonRow = (id: string, day: string, n: number) => ({
  id,
  user_id: "00000000-0000-4000-8000-000000000041",
  day,
  // A mediodía, salvo hoy antes de mediodía: un evento en el futuro dejaría el día de hoy sin contar.
  at: new Date(Math.min(Date.parse(`${day}T12:00:00`) + n * 60_000, Date.now() - 1000 + n)).toISOString(),
  type: "lesson_done",
  body: { lesson: "u_a1_01/l1", xp: 10, perfect: false, combo: 0 },
  received_at: new Date(Date.now() - 1000 + n).toISOString(),
});

test("siete días seguidos: meta del día cumplida, celebración y calendario", async ({ page }) => {
  const server = fakeProgressServer();
  const days = [6, 5, 4, 3, 2, 1, 0].map(localDay);
  days.forEach((day, i) => server.rows.push(lessonRow(`seed-${i}`, day, i)));
  await fakeAuth(page);
  await server.attach(page);
  await skipOnboarding(page);

  // Sin progreso: la meta está por hacer y no hay celebración.
  await page.goto("/");
  await expect(page.getByTestId("goal-text")).toHaveText("Meta del día: 0 / 10 urrats");
  await expect(page.getByTestId("goal-status")).toHaveText("Te faltan 10 urrats para la meta de hoy.");
  await expect(page.getByTestId("streak-milestone")).toHaveCount(0);

  await signIn(page);
  await page.goto("/");
  await expect(page.getByTestId("goal-streak")).toHaveText("Bidea: 7 días");
  await expect(page.getByTestId("goal-text")).toHaveText("Meta del día: 10 / 10 urrats");
  await expect(page.getByRole("progressbar", { name: "Meta del día: 10 de 10 urrats" })).toHaveAttribute("aria-valuenow", "100");
  await expect(page.getByTestId("goal-status")).toHaveText("Meta cumplida hoy. Mañana, otro paso.");
  await expect(page.getByTestId("streak-milestone")).toContainText("Zazpi egun!");
  await page.waitForTimeout(500); // la barra se anima hasta el 100 %
  await page.getByTestId("daily-goal").screenshot({ path: `${process.env.OUT}/p34-meta-y-celebracion.png` });

  await page.getByTestId("open-streak").click();
  await expect(page.getByTestId("streak-count")).toHaveText("7 días seguidos cumpliendo la meta");
  for (const day of days) await expect(page.getByTestId(`day-${day}`)).toHaveAccessibleName(/meta cumplida/);
  await expect(page.getByTestId(`day-${localDay(7)}`)).not.toHaveAccessibleName(/meta cumplida/);
  await expect(page.getByTestId("streak-club-status")).toContainText("Te faltan 23 días");
  await shot(page, "p34-calendario-racha");

  // Cambiar la meta en los ajustes vale desde hoy: 10 urrats ya no llegan a 30.
  await page.goto("/ajustes");
  await page.getByTestId("setting-goal-15").click();
  await expect(page.getByTestId("setting-goal-text")).toContainText("Tu meta de hoy es 30 urrats.");
  await expect.poll(() => server.rows.filter((r) => r.type === "goal").map((r) => (r.body as { xp: number }).xp), { timeout: 15_000 }).toEqual([30]);
  await page.goto("/");
  await expect(page.getByTestId("goal-text")).toHaveText("Meta del día: 10 / 30 urrats");
  await expect(page.getByTestId("goal-status")).toHaveText("Te faltan 20 urrats para la meta de hoy.");
  // Hoy ya se cumplió con la meta de antes: subirla no le quita el día a la racha.
  await expect(page.getByTestId("goal-streak")).toHaveText("Bidea: 7 días");
});

test("una racha cortada hace dos días se recupera desde /racha", async ({ page }) => {
  const server = fakeProgressServer();
  // 15 lecciones hace 4 y 3 días: 150 txanpon, lo que cuesta recuperar la racha.
  for (let i = 0; i < 15; i++) server.rows.push(lessonRow(`old-${i}`, localDay(i < 8 ? 4 : 3), i));
  await fakeAuth(page);
  await server.attach(page);
  await skipOnboarding(page);
  await signIn(page);
  await page.goto("/");
  await expect(page.getByTestId("goal-streak")).toHaveText("Bidea: 0 días");
  await expect(page.getByTestId("goal-repairable")).toHaveText("Tu Bidea de 2 días aún se puede recuperar.");
  await page.getByTestId("open-streak").click();
  await expect(page.getByTestId("streak-repair")).toContainText("150 txanpon");
  await page.getByTestId("streak-repair-buy").click();
  await expect(page.getByTestId("streak-count")).toHaveText("2 días seguidos cumpliendo la meta");
  await expect(page.getByTestId("streak-repair")).toHaveCount(0);
  for (const n of [2, 1]) await expect(page.getByTestId(`day-${localDay(n)}`)).toHaveAccessibleName(/día guardado/);
  await shot(page, "p34-racha-recuperada");
});

// P62: con el recordatorio a las 08:00 y una semana practicando a las 22:00, /racha dice que el aviso se movió.
test("tras una semana practicando a las 22:00, el recordatorio se mueve a esa hora", async ({ page }) => {
  const server = fakeProgressServer();
  [6, 5, 4, 3, 2, 1, 0].map(localDay).forEach((day, i) =>
    server.rows.push({
      ...lessonRow(`night-${i}`, day, i),
      // Las 22:00 locales; hoy, si aún no han llegado, ahora mismo (nada de eventos en el futuro).
      at: new Date(Math.min(Date.parse(`${day}T22:00:00`), Date.now() - 1000)).toISOString(),
    }),
  );
  await fakeAuth(page);
  await server.attach(page);
  await skipOnboarding(page);
  await page.addInitScript(() => localStorage.setItem("euskera.reminder.v1", JSON.stringify({ hour: 8, minute: 0 })));

  await page.goto("/racha");
  await expect(page.getByTestId("streak-reminder")).toHaveText(
    "Te avisamos a las 08:00, la hora que elegiste. Si practicas a otra hora varios días, el aviso se mueve con ella.",
  );

  await signIn(page);
  await page.goto("/");
  // Primero que llegue la semana sincronizada: el hito que aparece con ella mueve el botón.
  await expect(page.getByTestId("streak-milestone")).toBeVisible();
  await page.getByTestId("open-streak").click();
  await expect(page.getByTestId("streak-count")).toHaveText("7 días seguidos cumpliendo la meta");
  await expect(page.getByTestId("streak-reminder")).toHaveText("Te avisamos a las 22:00, la hora a la que sueles practicar.");
  await shot(page, "p62-recordatorio-22h");
  await page.getByTestId("streak-reminder").screenshot({ path: `${process.env.OUT}/p62-recordatorio-linea.png` });
});
