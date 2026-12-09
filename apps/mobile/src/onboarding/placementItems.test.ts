import { describe, expect, it } from "vitest";
import { PLACEMENT_ITEMS } from "./placementItems";

describe("banco de la prueba de nivel", () => {
  it("tiene las tres preguntas que el algoritmo puede pedir en cada nivel, cada una con su respuesta", () => {
    expect(Object.keys(PLACEMENT_ITEMS)).toEqual(["A1", "A2", "B1", "B2"]);
    for (const items of Object.values(PLACEMENT_ITEMS)) {
      expect(items).toHaveLength(3);
      for (const it of items) {
        expect(it.options[it.answer]).toBeDefined();
        expect(new Set(it.options).size).toBe(it.options.length);
      }
    }
  });
});
