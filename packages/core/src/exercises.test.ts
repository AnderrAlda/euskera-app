import { Sentence, Word } from "@euskera/schema";
import { describe, expect, it } from "vitest";
import { bankTiles, gap, gradeBlank, gradeTiles, matchPairs, matchVerdict, shuffled } from "./exercises";

const nik = Sentence.parse({
  id: "s_nik_kafea",
  eu: "Nik kafe bat nahi dut.",
  tokens: [
    { t: "Nik", lemma: "ni", gloss: "yo", stem: 2, tags: ["ergative"] },
    { t: "kafe", lemma: "kafe", gloss: "café" },
    { t: "bat", lemma: "bat", gloss: "un" },
    { t: "nahi", lemma: "nahi", gloss: "querer" },
    { t: "dut", lemma: "edun", gloss: "aux.", tags: ["aux_nor_nork"] },
  ],
  es: ["[yo|] quiero un café"],
  explanations: [{ wrong: "ni kafe bat nahi dut", tag: "ergative", why: "Falta la -k del ergativo: nik." }],
});
const ane = Sentence.parse({
  id: "s_ane",
  eu: "Ane, etxean nago.",
  tokens: [
    { t: "Ane", lemma: "Ane", gloss: "Ane" },
    { t: "etxean", lemma: "etxe", gloss: "en casa", stem: 4, tags: ["inessive"] },
    { t: "nago", lemma: "egon", gloss: "estoy" },
  ],
  es: ["Ane, estoy en casa"],
});
const words = ["etxe", "mendi", "kafe"].map((id, i) =>
  Word.parse({ id, lemma: id, gloss: ["casa", "monte", "café"][i], pos: "noun", forms: id === "etxe" ? { inessive: "etxean" } : {} }),
);

describe("shuffled", () => {
  it("es una permutación estable para la misma semilla", () => {
    const xs = [1, 2, 3, 4, 5, 6];
    expect(shuffled(xs, "a")).toEqual(shuffled(xs, "a"));
    expect([...shuffled(xs, "a")].sort()).toEqual(xs);
    expect(xs).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("no deja el orden original cuando hay más de una pieza", () => {
    for (const seed of ["a", "b", "s_nik_kafea", ""]) expect(shuffled([1, 2, 3], seed)).not.toEqual([1, 2, 3]);
    expect(shuffled([1], "a")).toEqual([1]);
  });
});

describe("bankTiles", () => {
  it("al euskera: las palabras de la frase y las de relleno; la primera sin la mayúscula que delata el orden", () => {
    expect([...bankTiles(nik, "eu", ["ni", "duzu"])].sort()).toEqual(["bat", "dut", "duzu", "kafe", "nahi", "ni", "nik"]);
  });

  it("conserva la mayúscula de un nombre propio", () => {
    expect(bankTiles(ane, "eu", [])).toContain("Ane");
  });

  it("al castellano: las palabras de la primera traducción aceptada", () => {
    expect([...bankTiles(nik, "es", ["tú"])].sort()).toEqual(["café", "quiero", "tú", "un", "yo"]);
  });
});

describe("gradeTiles", () => {
  it("las fichas en el orden del euskera, con el verbo al final, aciertan", () => {
    expect(gradeTiles(nik, "eu", ["nik", "kafe", "bat", "nahi", "dut"])).toEqual({ kind: "correct" });
  });

  it("la ficha de relleno del error previsto da su explicación", () => {
    expect(gradeTiles(nik, "eu", ["ni", "kafe", "bat", "nahi", "dut"])).toEqual({
      kind: "wrong",
      why: "Falta la -k del ergativo: nik.",
      tag: "ergative",
      best: "Nik kafe bat nahi dut.",
    });
  });

  it("el verbo fuera de su sitio es un error", () => {
    expect(gradeTiles(nik, "eu", ["nik", "nahi", "dut", "kafe", "bat"]).kind).toBe("wrong");
  });
});

describe("gap y gradeBlank", () => {
  it("parte la frase alrededor del token, con la puntuación en su sitio", () => {
    expect(gap(ane, 1)).toEqual({ before: "Ane, ", answer: "etxean", after: " nago." });
    expect(gap(nik, 0)).toEqual({ before: "", answer: "Nik", after: " kafe bat nahi dut." });
    expect(gap(nik, 4)).toEqual({ before: "Nik kafe bat nahi ", answer: "dut", after: "." });
  });

  it("encuentra el token aunque su texto aparezca antes dentro de otra palabra", () => {
    const s = Sentence.parse({ ...nik, eu: "Batzuk bat nahi dut.", tokens: [{ t: "Batzuk", lemma: "batzuk", gloss: "x" }, { t: "bat", lemma: "bat", gloss: "un" }, { t: "nahi", lemma: "nahi", gloss: "q" }, { t: "dut", lemma: "edun", gloss: "a" }] });
    expect(gap(s, 1)).toEqual({ before: "Batzuk ", answer: "bat", after: " nahi dut." });
  });

  it("con un token repetido, el hueco es la aparición que toca", () => {
    const s = Sentence.parse({ ...nik, eu: "Bat, bat eta bi.", tokens: [{ t: "Bat", lemma: "bat", gloss: "uno" }, { t: "bat", lemma: "bat", gloss: "uno" }, { t: "eta", lemma: "eta", gloss: "y" }, { t: "bi", lemma: "bi", gloss: "dos" }] });
    expect(gap(s, 0)).toEqual({ before: "", answer: "Bat", after: ", bat eta bi." });
    expect(gap(s, 1)).toEqual({ before: "Bat, ", answer: "bat", after: " eta bi." });
  });

  it("si el token no está tal cual en la frase, recompone con los tokens", () => {
    const s = Sentence.parse({ ...nik, eu: "Nik kafea nahi dut." });
    expect(gap(s, 2)).toEqual({ before: "Nik kafe ", answer: "bat", after: " nahi dut" });
  });

  it("corrige la palabra escrita en la frase entera: acierto, errata y error previsto", () => {
    expect(gradeBlank(nik, 0, "nik")).toEqual({ kind: "correct" });
    expect(gradeBlank(nik, 1, "kafa")).toEqual({ kind: "typo", expected: "kafe", got: "kafa" });
    expect(gradeBlank(nik, 0, "Ni")).toEqual({ kind: "wrong", why: "Falta la -k del ergativo: nik.", tag: "ergative", best: "Nik kafe bat nahi dut." });
  });
});

describe("matchPairs y matchVerdict", () => {
  it("empareja la palabra (o la forma pedida) con su glosa", () => {
    expect(matchPairs(words)).toEqual([
      { id: "etxe", eu: "etxe", es: "casa" },
      { id: "mendi", eu: "mendi", es: "monte" },
      { id: "kafe", eu: "kafe", es: "café" },
    ]);
    expect(matchPairs(words, "inessive")[0]).toEqual({ id: "etxe", eu: "etxean", es: "casa" });
    expect(matchPairs(words, "inessive")[1].eu).toBe("mendi");
  });

  it("sin fallos es un acierto; con fallos, un error que enseña las parejas", () => {
    const pairs = matchPairs(words);
    expect(matchVerdict(pairs, 0)).toEqual({ kind: "correct" });
    expect(matchVerdict(pairs, 2)).toEqual({
      kind: "wrong",
      why: "Has fallado 2 parejas.",
      best: "etxe = casa · mendi = monte · kafe = café",
    });
    expect(matchVerdict(pairs, 1).kind === "wrong" && matchVerdict(pairs, 1)).toMatchObject({ why: "Has fallado 1 pareja." });
  });
});
