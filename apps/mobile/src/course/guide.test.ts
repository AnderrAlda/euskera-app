import { describe, expect, it } from "vitest";
import { bundled } from "./bundled";
import { GRAMMAR, unitGuide } from "./guide";

const pack = bundled.ok ? bundled.pack : (() => { throw new Error("paquete roto"); })();

describe("unitGuide", () => {
  it("reúne la guía de la unidad de muestra en castellano", () => {
    const g = unitGuide(pack, "u_a1_01");
    expect(g).not.toBeNull();
    if (!g) return;
    expect(g.title).toBe("Lo de siempre");
    expect(g.body).toContain("verbo");
    // Vocabulario: las palabras nuevas de sus lecciones, sin repetir y en orden de aparición.
    expect(g.vocabulary.slice(0, 3)).toEqual([
      { eu: "kafe", es: "café" },
      { eu: "ogi", es: "pan" },
      { eu: "gaur", es: "hoy" },
    ]);
    expect(new Set(g.vocabulary.map((w) => w.eu)).size).toBe(g.vocabulary.length);
    // Frases clave con su traducción legible (sin la sintaxis de los patrones).
    expect(g.keySentences).toEqual([
      { eu: "Zurito bat, mesedez.", es: "Un zurito, por favor" },
      { eu: "Zer hartuko duzu?", es: "¿Qué vas a tomar?" },
    ]);
    expect(g.grammar).toEqual([GRAMMAR.word_order_focus, GRAMMAR.ergative]);
    expect(g.notes.map((n) => n.title)).toContain("El zurito");
  });

  it("no pierde ninguna palabra ni frase de la guía en ninguna unidad del paquete", () => {
    for (const unit of pack.units) {
      const g = unitGuide(pack, unit.id);
      const newWords = new Set(unit.lessons.flatMap((l) => l.newWords));
      expect(g?.vocabulary, unit.id).toHaveLength(newWords.size);
      expect(g?.keySentences, unit.id).toHaveLength(unit.guide.keySentences.length);
    }
  });

  it("devuelve null si la unidad no existe", () => {
    expect(unitGuide(pack, "u_nada")).toBeNull();
  });

  it("tiene un nombre en castellano para cada etiqueta de gramática", () => {
    for (const name of Object.values(GRAMMAR)) expect(name).toMatch(/^[A-ZÁÉÍÓÚ]/);
  });
});
