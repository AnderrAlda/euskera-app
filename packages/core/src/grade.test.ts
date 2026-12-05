import { Sentence } from "@euskera/schema";
import { describe, expect, it } from "vitest";
import { grade } from "./grade";

const gaur = Sentence.parse({
  id: "s_gaur_mendira", eu: "Gaur mendira noa.",
  tokens: [{ t: "Gaur", lemma: "gaur", gloss: "hoy" }, { t: "mendira", lemma: "mendi", gloss: "al monte", stem: 5, tags: ["allative"] }, { t: "noa", lemma: "joan", gloss: "voy" }],
  es: ["hoy voy al monte"], euAccepted: ["{gaur / mendira noa}"],
  explanations: [{ wrong: "gaur mendian noa", tag: "allative", why: "Con un verbo de movimiento se usa -ra: mendira." }],
});
const kafe = Sentence.parse({
  id: "s_nik_kafea", eu: "Nik kafe bat nahi dut.",
  tokens: [{ t: "Nik", lemma: "ni", gloss: "yo", stem: 2, tags: ["ergative"] }, { t: "kafe", lemma: "kafe", gloss: "café" }, { t: "bat", lemma: "bat", gloss: "un" }, { t: "nahi", lemma: "nahi", gloss: "querer" }, { t: "dut", lemma: "edun", gloss: "aux." }],
  es: ["[yo|] quiero un café"], euAccepted: ["[nik|] kafe bat nahi dut"],
  explanations: [{ wrong: "ni kafe bat nahi dut", tag: "ergative", why: "Con 'nahi dut' el sujeto lleva -k: nik." }],
});
const etxean = Sentence.parse({
  id: "s_etxean", eu: "Etxean nago.",
  tokens: [{ t: "Etxean", lemma: "etxe", gloss: "en casa", stem: 4 }, { t: "nago", lemma: "egon", gloss: "estoy" }],
  es: ["estoy en casa"],
});

describe("grade", () => {
  it("acepta el orden libre", () => expect(grade(gaur, "eu", "Mendira noa gaur").kind).toBe("correct"));
  it("trata un fallo en la raíz como errata", () => expect(grade(gaur, "eu", "gaur mensira noa").kind).toBe("typo"));
  it("trata un caso equivocado como error y lo explica", () =>
    expect(grade(gaur, "eu", "gaur mendian noa")).toMatchObject({ kind: "wrong", why: expect.stringContaining("-ra") }));
  it("trata un fallo de una letra en el sufijo como error", () => expect(grade(etxean, "eu", "etxea nago").kind).toBe("wrong"));
  it("trata una transposición en la raíz como errata", () => expect(grade(etxean, "eu", "extean nago").kind).toBe("typo"));
  it("explica el ergativo", () => expect(grade(kafe, "eu", "ni kafe bat nahi dut")).toMatchObject({ kind: "wrong", why: expect.stringContaining("nik") }));
  it("acepta el sujeto omitido", () => expect(grade(kafe, "eu", "kafe bat nahi dut").kind).toBe("correct"));
  it("acepta la traducción al castellano con partes opcionales", () => expect(grade(kafe, "es", "Quiero un café").kind).toBe("correct"));
});
