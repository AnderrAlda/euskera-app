// Panel de revisión: cada ítem lo revisan Opus, Sonnet y Haiku por separado, en sesiones que no vieron la
// generación. Antes, un modelo traduce la frase al castellano sin ver la traducción del ítem (retrotraducción
// ciega). Solo se aprueba con consenso: los tres aprueban y nadie señala un problema.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { stringify } from "yaml";
import { z } from "zod";
import { ask, MODELS, type Model } from "./models.ts";
import type { Item, Shell } from "./unit.ts";

const VERSION = 3; // súbelo al cambiar los prompts: invalida la caché y todo se vuelve a revisar

const Review = z.object({
  aprobado: z.boolean(),
  problemas: z.array(z.object({ campo: z.string(), motivo: z.string() })),
  sugerencias: z.array(z.string()),
});
export type Review = z.infer<typeof Review> & { model: Model };
export type PanelResult = { backtranslation?: string; reviews: Review[] };
// Consenso: los tres aprueban y nadie señala un error. Las sugerencias no bloquean.
export const consensus = (p: PanelResult) => p.reviews.length === MODELS.length && p.reviews.every((r) => r.aprobado && r.problemas.length === 0);

const COMMON = `Eres revisor de euskera batua para una app que enseña euskera a adultos hispanohablantes, desde castellano. No escribiste este contenido.
Distingue dos cosas:
- "problemas": ERRORES que enseñarían algo falso o confuso al alumno: euskera incorrecto según Euskaltzaindia, poco natural (calco del castellano), traducción o glosa que no corresponde, dato falso, explicación equivocada. Un solo error = aprobado=false.
- "sugerencias": mejoras opcionales de algo que ya es correcto (más formas, más matices, otra redacción). No bloquean: si solo hay sugerencias, aprobado=true.
No pidas campos que el tipo de ítem no tiene. Juzga el ítem tal como es, no lo que podría añadirse.`;

const CRITERIA: Record<Item["kind"] | "note", string> = {
  word: `Es una PALABRA del vocabulario de la unidad (no una frase: no tiene tokens, stem ni explicaciones). Comprueba:
- El lema existe en batua y está bien escrito; la categoría (pos) es correcta.
- La glosa en castellano es correcta para el uso de la unidad.
- Las formas en "forms", si hay, son correctas y su glosa también.
- La retrotraducción ciega (otro modelo tradujo la palabra con solo la situación como contexto): si significa otra cosa, comprueba si el fallo es de la glosa o del traductor; solo es problema si la glosa está mal.
Una palabra suelta no tiene que "mostrar la situación"; basta con que sea útil en ella.`,
  sentence: `Es una FRASE de una lección. Comprueba:
- El euskera es correcto según Euskaltzaindia (ortografía, declinación, verbo y auxiliar, concordancia, orden) y natural: lo diría un euskaldun en esa situación.
- Las traducciones al castellano ("es") son fieles. Las alternativas aceptadas son todas correctas (patrones: [a|b] alternativas, [a|] opcional, {x / y} cualquier orden).
- La retrotraducción ciega significa lo mismo que la traducción del ítem.
- Cada token: lema correcto, glosa correcta, "stem" (si está) = número de letras de la raíz antes del sufijo, etiquetas correctas. Un token sin sufijo no necesita stem.
- Cada respuesta incorrecta prevista ("explanations.wrong") es de verdad incorrecta, y su explicación es correcta y clara.
- Es útil en la vida real y adecuada al nivel.`,
  text: `Es la GUÍA de la unidad: texto en castellano que explica gramática y vocabulario. Comprueba que cada afirmación gramatical es cierta (sin reglas falsas ni generalizaciones engañosas), que el euskera citado es correcto y que no hay restos de formato.`,
  note: `Es una NOTA CULTURAL breve. Comprueba que es cierta, sin estereotipos ni caricaturas de lo vasco, y que el euskera citado es correcto.`,
};

// El texto suelto va tal cual: en YAML saldría como bloque plegado (">-" y líneas cortadas), y los revisores
// lo tomaban por un defecto del contenido. Lo demás va en YAML sin plegar líneas.
const render = (raw: unknown) => (typeof raw === "string" ? raw : stringify(raw, { lineWidth: 0 }));

async function review(it: Item, shell: Shell): Promise<PanelResult> {
  const sentence = it.kind === "sentence" ? (it.raw as { eu?: string }).eu : undefined;
  const word = it.kind === "word" ? (it.raw as { lemma?: string }).lemma : undefined;
  const source = sentence ?? word;
  const backtranslation = source
    ? (await ask("sonnet", "Traduces del euskera al castellano. Da solo la traducción más natural.",
        `Contexto: ${shell.situation}\nTraduce al castellano: ${source}`, z.object({ traduccion: z.string() }))).traduccion
    : undefined;
  const kind = it.kind === "text" && it.id !== "guide" ? "note" : it.kind;
  const prompt = `Unidad: ${shell.title} (${shell.cefr}). Situación: ${shell.situation}.
${CRITERIA[kind]}
${backtranslation ? `\nRetrotraducción ciega (otro modelo tradujo el euskera sin ver la traducción del ítem): ${backtranslation}\n` : ""}
Ítem:
${render(it.raw)}`;
  const reviews = await Promise.all(MODELS.map(async (model) => ({ model, ...(await ask(model, COMMON, prompt, Review)) })));
  return { backtranslation, reviews };
}

// Caché por hash del ítem: solo se revisa lo que cambió. Se versiona junto al contenido como registro de aprobación.
export class PanelCache {
  private data: Record<string, PanelResult>;
  constructor(private path: string) {
    const raw = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {};
    this.data = raw.version === VERSION ? raw.items : {};
  }
  // Se escribe tras cada revisión: si la ejecución se corta, lo ya revisado no se vuelve a pagar.
  async get(it: Item, shell: Shell): Promise<PanelResult> {
    if (!this.data[it.hash]) {
      this.data[it.hash] = await review(it, shell);
      writeFileSync(this.path, JSON.stringify({ version: VERSION, items: this.data }, null, 1) + "\n");
    }
    return this.data[it.hash]!;
  }
  // Guarda solo las entradas de los ítems actuales: lo descartado o regenerado no se queda en el registro.
  save(keep: Item[]) {
    const items = Object.fromEntries(keep.filter((i) => this.data[i.hash]).map((i) => [i.hash, this.data[i.hash]]));
    writeFileSync(this.path, JSON.stringify({ version: VERSION, items }, null, 1) + "\n");
  }
}
