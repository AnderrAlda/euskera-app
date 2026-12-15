// Ejercicios del P16 en la lección 1: banco de fichas, emparejar, completar el hueco y completar el diálogo.
// Aquí el banco acierta y los otros tres fallan; lesson.spec.ts hace lo contrario. Las fichas son botones
// con nombre (lector de pantalla) y se pueden accionar con el teclado.
import { expect, test } from "@playwright/test";
import { buildTiles, matchAll, passListening } from "./l1";
import { skipOnboarding } from "./onboarded";

test("fichas, parejas, hueco y diálogo con su corrección", async ({ page }) => {
  const shot = (name: string) => page.screenshot({ path: `${process.env.OUT}/${name}.png`, fullPage: true });
  const check = async () => {
    await page.getByTestId("check").click();
  };
  await skipOnboarding(page);
  await page.goto("/");
  await page.getByTestId("lesson-u_a1_01/l1").click();

  // 1. Banco de fichas: cada ficha es un botón con su palabra; tocar una de la respuesta la devuelve al banco.
  await expect(page.getByText("Construye la frase en euskera")).toBeVisible();
  const bank = page.getByTestId("bank");
  await expect(bank.getByRole("button")).toHaveCount(7);
  await expect(bank.getByRole("button", { name: "nik", exact: true })).toBeVisible();
  await buildTiles(page, ["duzu"]);
  await expect(page.getByTestId("answer-tiles").getByRole("button", { name: "duzu" })).toBeVisible();
  await expect(bank.getByTestId("tile-duzu")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("picked-duzu").click();
  await expect(bank.getByTestId("tile-duzu")).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByTestId("picked-duzu")).toHaveCount(0);
  // Con el teclado: la ficha se usa con Enter y se devuelve con otro Enter; el foco no se pierde.
  await bank.getByTestId("tile-nik").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("picked-nik")).toBeVisible();
  await expect(bank.getByTestId("tile-nik")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("picked-nik")).toHaveCount(0);
  await page.keyboard.press("Enter");
  await buildTiles(page, ["kafe", "bat", "nahi", "dut"]);
  await shot("14-banco-fichas");
  await check();
  await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
  await page.getByTestId("continue").click();

  // 2 y 3 (P15): un acierto y un fallo.
  await page.getByTestId("answer-input").fill("Hoy voy al monte");
  await check();
  await page.getByTestId("continue").click();
  await page.getByTestId("option-1").click();
  await check();
  await expect(page.getByTestId("lives")).toHaveText("♥ 4");
  await page.getByTestId("continue").click();

  // Elegir la imagen (P17): cada opción es un radio con el significado como nombre accesible.
  await expect(page.getByRole("radio", { name: "café" })).toBeVisible();
  await page.getByRole("radio", { name: "café" }).click();
  await check();
  await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
  await page.getByTestId("continue").click();

  // 4. Emparejar con un fallo: la pareja equivocada se marca y no se fija; al terminar, cuenta como error.
  await expect(page.getByText("Empareja cada palabra con su significado")).toBeVisible();
  await page.getByTestId("pair-eu-etxe").click();
  await expect(page.getByTestId("pair-eu-etxe")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("pair-es-mendi").click();
  await expect(page.getByTestId("pair-es-mendi")).not.toBeDisabled();
  await expect(page.getByTestId("match-status")).toHaveText("«etxe» y «monte» no son pareja.");
  await shot("15-emparejar-fallo");
  await matchAll(page, ["etxe", "mendi", "kafe", "ogi"]);
  await expect(page.getByTestId("pair-eu-ogi")).toBeDisabled();
  await expect(page.getByRole("button", { name: "ogi, emparejada" })).toBeVisible();
  await expect(page.getByTestId("verdict")).toHaveText("No es correcto");
  await expect(page.getByTestId("why")).toHaveText("Has fallado 1 pareja.");
  await expect(page.getByTestId("best")).toContainText("etxe = casa");
  await expect(page.getByTestId("lives")).toHaveText("♥ 3");
  await page.getByTestId("continue").click();

  // 5. Completar el hueco: la opción elegida se ve en la frase; la incorrecta explica el caso.
  await expect(page.getByTestId("prompt")).toHaveText("____ nago.");
  await page.getByTestId("option-1").click();
  await expect(page.getByTestId("prompt")).toHaveText("Etxera nago.");
  await check();
  await expect(page.getByTestId("verdict")).toHaveText("No es correcto");
  await expect(page.getByTestId("best")).toHaveText("Etxean");
  await expect(page.getByTestId("why")).toContainText("-ra es movimiento");
  await shot("16-hueco-fallo");
  await page.getByTestId("continue").click();

  // 6. Completar el diálogo: quién habla en cada turno y la réplica que falta.
  await expect(page.getByTestId("turn-0")).toContainText("Mikel");
  await expect(page.getByTestId("turn-0")).toContainText("Zer hartuko duzu?");
  await expect(page.getByTestId("turn-1")).toContainText("Ane");
  await expect(page.getByTestId("turn-1")).toContainText("____");
  await page.getByTestId("option-1").click();
  await check();
  await expect(page.getByTestId("verdict")).toHaveText("No es correcto");
  await expect(page.getByTestId("best")).toHaveText("Zurito bat, mesedez.");
  await expect(page.getByTestId("why")).toHaveText("No responde a la pregunta.");
  await expect(page.getByTestId("lives")).toHaveText("♥ 1");
  await shot("17-dialogo-fallo");
  await page.getByTestId("continue").click();

  // Los dos de escucha (P18): aciertos.
  await passListening(page);

  // Leer y responder (P17): un acierto.
  await page.getByRole("radio", { name: "Los lunes" }).click();
  await check();
  await expect(page.getByTestId("verdict")).toHaveText("¡Bien!");
  await page.getByTestId("continue").click();
  await expect(page.getByTestId("summary-accuracy")).toHaveText("Precisión: 60 %");
});
