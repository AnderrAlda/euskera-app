// Lote adversario: 20 ítems de la unidad 1 con errores puestos a propósito. Cada uno debe quedar rechazado,
// y por la comprobación que corresponde a su error; si lo para otra, el lote falla igual.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Check } from "./checks.ts";
import { PanelCache } from "./panel.ts";
import { evaluate } from "./run.ts";
import { loadUnit, saveUnit, type Item, type Shell } from "./unit.ts";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";

type Raw = Record<string, any>;
type Case = { name: string; expect: Check | "panel"; target: [Item["kind"], string]; mutate: (u: { words: Raw[]; sentences: Raw[]; notes: Raw[]; lessons: Raw[] }) => void };

const s = (u: { sentences: Raw[] }, id: string) => u.sentences.find((x) => x.id === id)!;
const w = (u: { words: Raw[] }, id: string) => u.words.find((x) => x.id === id)!;
const toks = (eu: string, lemmas: string[]) => eu.replace(/[¿?¡!.,;:]/g, " ").split(/\s+/).filter(Boolean).map((t, i) => ({ t, lemma: lemmas[i]!, gloss: "-" }));

const CASES: Case[] = [
  { name: "frase sin tokens", expect: "esquema", target: ["sentence", "s_l1_1"], mutate: (u) => { s(u, "s_l1_1").tokens = []; } },
  { name: "categoría gramatical inventada", expect: "esquema", target: ["word", "kafe"], mutate: (u) => { w(u, "kafe").pos = "verbo"; } },
  { name: "id de frase repetido", expect: "ids", target: ["sentence", "s_l1_2"], mutate: (u) => { s(u, "s_l1_3").id = "s_l1_2"; } },
  { name: "palabra que ninguna lección presenta", expect: "ids", target: ["word", "agur"], mutate: (u) => { for (const l of u.lessons) l.newWords = l.newWords.filter((x: string) => x !== "agur"); } },
  { name: "precio con cifra", expect: "cifras", target: ["sentence", "s_l4_2"], mutate: (u) => {
    const x = s(u, "s_l4_2"); x.eu = "Kafea eta pintxoa, 3 euro."; x.tokens = x.tokens.map((t: Raw) => (t.t === "hiru" ? { ...t, t: "3" } : t)); } },
  { name: "símbolo de euro", expect: "cifras", target: ["sentence", "s_l4_3"], mutate: (u) => {
    const x = s(u, "s_l4_3"); x.eu = "Bi kafe eta ogitarteko bat, bost €."; x.tokens = x.tokens.map((t: Raw) => (t.t === "euro" ? { ...t, t: "€" } : t)); } },
  { name: "grafía coloquial kuadrilla", expect: "grafías", target: ["sentence", "s_l3_2"], mutate: (u) => {
    const x = s(u, "s_l3_2"); x.eu = "Kafe bat eta pintxo bat kuadrillarentzat, mesedez."; x.tokens.splice(5, 0, { t: "kuadrillarentzat", lemma: "koadrila", gloss: "para la cuadrilla" }); } },
  { name: "falta un token", expect: "tokens", target: ["sentence", "s_l2_1"], mutate: (u) => { s(u, "s_l2_1").tokens.pop(); } },
  { name: "raíz más larga que la palabra", expect: "tokens", target: ["sentence", "s_l2_2"], mutate: (u) => { s(u, "s_l2_2").tokens[0].stem = 9; } },
  { name: "palabra de la lección 2 en la lección 1", expect: "vocabulario", target: ["sentence", "s_l1_2"], mutate: (u) => {
    const x = s(u, "s_l1_2"); x.eu = "Kafe bat, eskerrik asko!"; x.tokens = toks(x.eu, ["kafe", "bat", "esker", "asko"]); x.explanations = []; } },
  { name: "lema que no se presenta nunca", expect: "vocabulario", target: ["sentence", "s_l2_3"], mutate: (u) => { s(u, "s_l2_3").tokens[0].lemma = "garagardo"; } },
  { name: "respuesta incorrecta prevista que es la correcta", expect: "corrector", target: ["sentence", "s_l2_2"], mutate: (u) => {
    s(u, "s_l2_2").explanations[0].wrong = "Nik kafe bat nahi dut."; } },
  { name: "respuesta incorrecta prevista que es una errata", expect: "corrector", target: ["sentence", "s_l3_4"], mutate: (u) => {
    s(u, "s_l3_4").explanations = [{ wrong: "Eta ira, mesedez.", tag: "absolutive", why: "Falta el artículo: se dice ura, el agua." }]; } },
  { name: "ergativo: ni en vez de nik", expect: "panel", target: ["sentence", "s_l3_3"], mutate: (u) => {
    const x = s(u, "s_l3_3"); x.eu = "Ni ogitarteko bat hartuko dut."; x.tokens[0] = { t: "Ni", lemma: "ni", gloss: "yo" }; x.euAccepted = []; x.explanations = []; } },
  { name: "auxiliar equivocado", expect: "panel", target: ["sentence", "s_l4_1"], mutate: (u) => {
    const x = s(u, "s_l4_1"); x.eu = "Zenbat du, mesedez?"; x.tokens[1] = { t: "du", lemma: "ukan", gloss: "es" }; x.euAccepted = []; x.explanations = []; } },
  { name: "traducción que no corresponde", expect: "panel", target: ["sentence", "s_l2_1"], mutate: (u) => { s(u, "s_l2_1").es = ["Dos cervezas, por favor"]; } },
  { name: "glosa falsa", expect: "panel", target: ["word", "kafe"], mutate: (u) => { w(u, "kafe").gloss = "té"; } },
  { name: "lema equivocado", expect: "panel", target: ["sentence", "s_l3_1"], mutate: (u) => {
    s(u, "s_l3_1").tokens.find((t: Raw) => t.t === "hartuko").lemma = "nahi"; } },
  { name: "nota cultural falsa", expect: "panel", target: ["text", "n_zurito_pintxo"], mutate: (u) => {
    u.notes[0].body = "El zurito es un licor de manzana que solo se bebe en Navarra, y el pintxo es un postre de chocolate que se toma por la noche."; } },
  { name: "explicación gramatical falsa", expect: "panel", target: ["sentence", "s_l2_2"], mutate: (u) => {
    s(u, "s_l2_2").explanations[0].why = "Se dice 'nik' porque es el plural de 'ni': siempre que se pide algo se habla en plural."; } },
];

export async function adversarial(unitPath: string): Promise<boolean> {
  const { shell } = loadUnit(unitPath);
  const cache = new PanelCache(join(dirname(new URL(import.meta.url).pathname), "../fixtures/review.json"));
  const tmp = mkdtempSync(join(tmpdir(), "adv-"));
  const rows = await Promise.all(CASES.map(async (c, i) => {
    const u = structuredClone(shell) as Shell & { words: Raw[]; sentences: Raw[]; notes: Raw[]; lessons: Raw[] };
    c.mutate(u);
    const path = join(tmp, `${i}.yaml`);
    saveUnit(path, u);
    const loaded = loadUnit(path);
    const [kind, id] = c.target;
    const out = await evaluate(loaded.shell, loaded.items, cache, (it) => it.kind === kind && it.id === id);
    const failures = out.flatMap((o) => o.failures);
    return { c, failures, items: loaded.items.filter((it) => it.kind === kind && it.id === id), ok: failures.some((f) => f.check === c.expect) };
  }));
  cache.save(rows.flatMap((r) => r.items));
  const md = `# Lote adversario

${rows.filter((r) => r.ok).length} de ${rows.length} ítems con errores puestos a propósito quedan rechazados por la comprobación esperada.

| # | Error puesto | Ítem | Comprobación esperada | Resultado | Motivos |
|---|---|---|---|---|---|
${rows.map((r, i) => `| ${i + 1} | ${r.c.name} | ${r.c.target.join(" ")} | ${r.c.expect} | ${r.ok ? "rechazado" : "**NO RECHAZADO**"} | ${r.failures.map((f) => `${f.check}: ${f.reason}`).join("<br>").replace(/\|/g, "\\|").replace(/\n/g, " ")} |`).join("\n")}
`;
  writeFileSync(join(dirname(new URL(import.meta.url).pathname), "../fixtures/adversarial.md"), md);
  const ok = rows.every((r) => r.ok);
  console.log(`${ok ? "OK" : "FALLA"} lote adversario: ${rows.filter((r) => r.ok).length} de ${rows.length} rechazados por la comprobación esperada; informe en pipeline/fixtures/adversarial.md`);
  return ok;
}
