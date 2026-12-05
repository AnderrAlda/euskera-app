import { readFileSync } from "node:fs"; import { parse } from "yaml"; import { Pack } from "./schema.ts";
const base = () => parse(readFileSync(new URL("./sample.yaml", import.meta.url), "utf8"));
const muts: [string, (p: any) => void][] = [
  ["8 palabras nuevas", (p) => { p.units[0].lessons[0].newWords = ["a","b","c","d","e","f","g","h"]; }],
  ["dos opciones correctas", (p) => { p.units[0].lessons[0].exercises[2].options[1].correct = true; }],
  ["tipo de ejercicio inventado", (p) => { p.units[0].lessons[0].exercises[0].kind = "dictado"; }],
  ["nivel C1", (p) => { p.units[0].cefr = "C1"; }],
  ["explicación vacía", (p) => { p.sentences[1].explanations[0].why = "no"; }],
];
for (const [name, m] of muts) { const p = base(); m(p); const r = Pack.safeParse(p); console.log(r.success ? "ACEPTA (mal)" : "rechaza    ", name); }
