import { describe, expect, it } from "vitest";
import { grade } from "./grade";

describe("grade", () => {
  it("acepta la respuesta sin importar mayúsculas ni puntuación", () => {
    expect(grade("kaixo, zer moduz", ["Kaixo, zer moduz?"])).toEqual({ kind: "correct" });
  });
  it("acepta cualquier respuesta de la lista", () => {
    expect(grade("Egun on", ["Kaixo", "Egun on"])).toEqual({ kind: "correct" });
  });
  it("rechaza otra palabra y propone la primera respuesta aceptada", () => {
    expect(grade("Agur", ["Kaixo", "Egun on"])).toEqual({ kind: "wrong", best: "Kaixo" });
  });
});
