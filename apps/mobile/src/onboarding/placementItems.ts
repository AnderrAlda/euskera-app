// Banco de la prueba de nivel (roadmap P22): tres preguntas por nivel MCER, en el orden en que se hacen. El
// algoritmo (@euskera/core, placement.ts) nunca pide más de tres de un nivel. Son provisionales: cuando el
// contenido tenga unidades de A2 a B2, el banco saldrá de ellas y pasará por el validador de `content/`.
import type { Cefr } from "@euskera/schema";

export type PlacementItem = {
  /** La consigna, en castellano. */
  ask: string;
  /** La frase en euskera sobre la que se pregunta, si la hay. */
  eu?: string;
  options: readonly string[];
  /** En qué idioma están las opciones (para el lector de pantalla). */
  optionsIn: "eu" | "es";
  /** Índice de la opción correcta. */
  answer: number;
};

export const PLACEMENT_ITEMS: Record<Cefr, readonly PlacementItem[]> = {
  A1: [
    { ask: "¿Cómo se dice «buenos días»?", options: ["Gabon", "Egun on", "Eskerrik asko"], optionsIn: "eu", answer: 1 },
    { ask: "Completa la frase.", eu: "Ni Ane ___.", options: ["naiz", "da", "dira"], optionsIn: "eu", answer: 0 },
    { ask: "¿Qué significa?", eu: "Kafe bat, mesedez.", options: ["Dos cafés, gracias.", "¿Hay café?", "Un café, por favor."], optionsIn: "es", answer: 2 },
  ],
  A2: [
    { ask: "Completa: «Ayer fui al monte».", eu: "Atzo mendira ___.", options: ["joango naiz", "joan nintzen", "joaten naiz"], optionsIn: "eu", answer: 1 },
    { ask: "Completa: «Tengo dos gatos».", eu: "Bi katu ___.", options: ["ditut", "dut", "naiz"], optionsIn: "eu", answer: 0 },
    { ask: "¿Qué significa?", eu: "Nora zoaz?", options: ["¿De dónde eres?", "¿Dónde estás?", "¿Adónde vas?"], optionsIn: "es", answer: 2 },
  ],
  B1: [
    { ask: "Completa: «Si llueve, nos quedaremos en casa».", eu: "Euria ari badu, etxean ___.", options: ["geratu ginen", "geratuko gara", "geratu gara"], optionsIn: "eu", answer: 1 },
    { ask: "Completa: «El libro que estoy leyendo es muy interesante».", eu: "Irakurtzen ari ___ liburua oso interesgarria da.", options: ["naizen", "naiz", "naizela"], optionsIn: "eu", answer: 0 },
    { ask: "Completa: «Me han dicho que Mikel está enfermo».", eu: "Esan didate Mikel gaixorik ___.", options: ["dago", "dagoen", "dagoela"], optionsIn: "eu", answer: 2 },
  ],
  B2: [
    { ask: "Completa: «Si tuviera dinero, compraría una casa».", eu: "Dirua izango banu, etxe bat ___.", options: ["erosiko dut", "erosiko nuke", "erosi nuen"], optionsIn: "eu", answer: 1 },
    { ask: "Completa: «No sé si vendrá».", eu: "Ez dakit etorriko ___.", options: ["den", "dela", "da"], optionsIn: "eu", answer: 0 },
    { ask: "Completa: «Le he dado unas flores a mamá».", eu: "Amari lore batzuk eman ___.", options: ["diot", "dizkit", "dizkiot"], optionsIn: "eu", answer: 2 },
  ],
};
