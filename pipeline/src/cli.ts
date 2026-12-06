// npm run content -- <orden>
//   generate <encargo.yaml>  genera la unidad con Opus y la pasa por el pipeline (regenera y descarta)
//   build <unit.yaml>        pasa una unidad existente por el pipeline, regenerando y descartando
//   verify                   comprueba todas las unidades de content/ sin cambiarlas y el lote adversario
//   adversarial              solo el lote adversario
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parse } from "yaml";
import { adversarial } from "./adversarial.ts";
import { generateUnit, Spec } from "./generate.ts";
import { markdown } from "./report.ts";
import { build } from "./run.ts";
import { saveUnit } from "./unit.ts";

const ROOT = new URL("../..", import.meta.url).pathname;
const units = () => readdirSync(join(ROOT, "content"), { recursive: true, encoding: "utf8" })
  .filter((p) => p.endsWith("unit.yaml")).sort().map((p) => join(ROOT, "content", p));

async function runBuild(path: string, fix: boolean) {
  const r = await build(path, { fix, audio: process.env.PIPELINE_AUDIO !== "0" });
  // El informe de build se versiona junto a la unidad. El de verify va a .verify/: verify no cambia content/.
  const dir = fix ? dirname(path) : join(ROOT, ".verify/content", r.unit);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "report.md"), markdown(r));
  console.log(`${r.ok ? "OK" : "FALLA"} ${r.unit}: ${r.approved.words} palabras, ${r.approved.sentences} frases; informe en ${join(dir, "report.md")}`);
  return r.ok;
}

const [cmd, rel] = process.argv.slice(2);
const arg = rel && resolve(process.env.INIT_CWD ?? process.cwd(), rel); // npm ejecuta el script desde pipeline/
let ok = true;
if (cmd === "generate") {
  const spec = Spec.parse(parse(readFileSync(arg!, "utf8")));
  const path = join(ROOT, "content", spec.cefr.toLowerCase(), spec.id, "unit.yaml");
  if (existsSync(path)) throw new Error(`${path} ya existe: usa build`);
  mkdirSync(dirname(path), { recursive: true });
  console.log(`== Generando ${spec.id} con Opus`);
  const unit = await generateUnit(spec);
  saveUnit(path, { ...unit, words: unit.words, sentences: unit.sentences, notes: unit.notes });
  ok = await runBuild(path, true);
} else if (cmd === "build") {
  ok = await runBuild(arg!, true);
} else if (cmd === "verify") {
  for (const u of units()) ok = (await runBuild(u, false)) && ok;
  ok = (await adversarial(units()[0]!)) && ok;
} else if (cmd === "adversarial") {
  ok = await adversarial(arg ?? units()[0]!);
} else {
  console.error("Uso: npm run content -- generate <encargo.yaml> | build <unit.yaml> | verify | adversarial");
  ok = false;
}
process.exit(ok ? 0 : 1);
