import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { Pack } from "./index";

// La muestra vive junto al ADR 0003; se lee in situ, sin copiarla.
const muestra = new URL("../../../docs/adr/evidencia/formato/sample.yaml", import.meta.url);
const base = () => parse(readFileSync(muestra, "utf8"));

// Rechazo por la razón correcta: algún fallo cuya ruta empieza por la del campo mutado.
const rechazaEn = (p: unknown, ruta: (string | number)[]) => {
  const r = Pack.safeParse(p);
  expect(r.success).toBe(false);
  if (r.success) return;
  const hit = r.error.issues.some((i) => ruta.every((seg, k) => i.path[k] === seg));
  expect(hit, JSON.stringify(r.error.issues.map((i) => i.path))).toBe(true);
};

describe("Pack", () => {
  it("acepta el paquete de muestra", () => {
    const r = Pack.safeParse(base());
    expect(r.success, r.success ? "" : JSON.stringify(r.error.issues)).toBe(true);
  });

  const lesson = ["units", 0, "lessons", 0];

  it("rechaza 8 palabras nuevas", () => {
    const p = base();
    p.units[0].lessons[0].newWords = ["a", "b", "c", "d", "e", "f", "g", "h"];
    rechazaEn(p, [...lesson, "newWords"]);
  });

  it("rechaza dos opciones correctas", () => {
    const p = base();
    p.units[0].lessons[0].exercises[2].options[1].correct = true;
    rechazaEn(p, [...lesson, "exercises", 2, "options"]);
  });

  it("rechaza un tipo de ejercicio inventado", () => {
    const p = base();
    p.units[0].lessons[0].exercises[0].kind = "dictado";
    rechazaEn(p, [...lesson, "exercises", 0, "kind"]);
  });

  it("rechaza el nivel C1", () => {
    const p = base();
    p.units[0].cefr = "C1";
    rechazaEn(p, ["units", 0, "cefr"]);
  });

  it("rechaza una explicación vacía", () => {
    const p = base();
    p.sentences[1].explanations[0].why = "no";
    rechazaEn(p, ["sentences", 1, "explanations", 0, "why"]);
  });
});
