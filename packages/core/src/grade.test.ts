import { Sentence } from "@euskera/schema";
import { describe, expect, it } from "vitest";
import { expand, grade } from "./grade";

const gaurMendira = Sentence.parse({
  id: "s_gaur_mendira",
  eu: "Gaur mendira noa.",
  tokens: [
    { t: "Gaur", lemma: "gaur", gloss: "hoy" },
    { t: "mendira", lemma: "mendi", gloss: "al monte", stem: 5, tags: ["allative"] },
    { t: "noa", lemma: "joan", gloss: "voy" },
  ],
  es: ["hoy voy al monte", "hoy me voy al monte", "voy al monte hoy"],
  euAccepted: ["{gaur / mendira noa}"],
  explanations: [
    { wrong: "gaur mendian noa", tag: "allative", why: "Con un verbo de movimiento se usa -ra (a dónde vas): mendira. -n (mendian) indica dónde estás." },
  ],
});

const nikKafea = Sentence.parse({
  id: "s_nik_kafea",
  eu: "Nik kafe bat nahi dut.",
  tokens: [
    { t: "Nik", lemma: "ni", gloss: "yo", stem: 2, tags: ["ergative"] },
    { t: "kafe", lemma: "kafe", gloss: "café" },
    { t: "bat", lemma: "bat", gloss: "un" },
    { t: "nahi", lemma: "nahi", gloss: "querer" },
    { t: "dut", lemma: "edun", gloss: "(lo) tengo / aux.", tags: ["aux_nor_nork"] },
  ],
  es: ["[yo|] quiero un café"],
  euAccepted: ["[nik|] kafe bat nahi dut"],
  explanations: [
    { wrong: "ni kafe bat nahi dut", tag: "ergative", why: "Con 'nahi dut' hay alguien que quiere algo, así que el sujeto lleva -k (ergativo): nik, no ni." },
  ],
});

const etxean = Sentence.parse({
  id: "s_etxean",
  eu: "Etxean nago.",
  tokens: [
    { t: "Etxean", lemma: "etxe", gloss: "en casa", stem: 4, tags: ["inessive"] },
    { t: "nago", lemma: "egon", gloss: "estoy" },
  ],
  es: ["estoy en casa"],
  explanations: [
    { wrong: "etxera nago", tag: "inessive", why: "'Nago' es estar en un sitio: se usa -n (etxean). -ra (etxera) es para ir hacia la casa." },
    { wrong: "etxea nago", tag: "inessive", why: "Falta el caso de lugar: 'etxea' es 'la casa'; 'en casa' es etxean." },
  ],
});

const koadrila = Sentence.parse({
  id: "s_koadrila",
  eu: "Ostiraletan koadrilarekin afaltzen dut.",
  tokens: [
    { t: "Ostiraletan", lemma: "ostiral", gloss: "los viernes", stem: 7 },
    { t: "koadrilarekin", lemma: "koadrila", gloss: "con la cuadrilla", stem: 8 },
    { t: "afaltzen", lemma: "afaldu", gloss: "cenar" },
    { t: "dut", lemma: "edun", gloss: "aux.", tags: ["aux_nor_nork"] },
  ],
  es: ["los viernes ceno con la cuadrilla", "ceno con la cuadrilla los viernes"],
  euAccepted: ["{ostiraletan / koadrilarekin afaltzen dut}"],
});

describe("grade", () => {
  it("acepta cualquier orden en un patrón {a / b}", () => {
    expect(grade(gaurMendira, "eu", "Mendira noa gaur")).toEqual({ kind: "correct", other: "Gaur mendira noa." });
  });
  it("acepta la frase original ignorando mayúsculas y puntuación", () => {
    expect(grade(gaurMendira, "eu", "GAUR, mendira noa!")).toEqual({ kind: "correct" });
  });
  it("trata como errata un fallo en la raíz", () => {
    expect(grade(gaurMendira, "eu", "gaur mensira noa")).toEqual({ kind: "typo", expected: "mendira", got: "mensira" });
  });
  it("trata un caso equivocado como error aunque la distancia sea pequeña", () => {
    expect(grade(gaurMendira, "eu", "gaur mendian noa").kind).toBe("wrong");
  });
  it("explica el error previsto del alativo", () => {
    expect(grade(gaurMendira, "eu", "gaur mendian noa")).toMatchObject({
      kind: "wrong",
      why: expect.stringContaining("-ra"),
      best: "Gaur mendira noa.",
    });
  });
  it("trata como error un fallo en el sufijo aunque la distancia sea 1", () => {
    expect(grade(etxean, "eu", "etxea nago")).toMatchObject({ kind: "wrong", why: expect.stringContaining("Falta el caso de lugar") });
  });
  it("trata como errata un fallo en la raíz con sufijo correcto", () => {
    expect(grade(etxean, "eu", "extean nago")).toEqual({ kind: "typo", expected: "etxean", got: "extean" });
  });
  it("trata el ergativo omitido como error", () => {
    expect(grade(nikKafea, "eu", "ni kafe bat nahi dut")).toMatchObject({ kind: "wrong", why: expect.stringContaining("ergativo") });
  });
  it("acepta el sujeto omitido", () => {
    expect(grade(nikKafea, "eu", "kafe bat nahi dut")).toEqual({ kind: "correct", other: "Nik kafe bat nahi dut." });
  });
  it("trata un fallo en el auxiliar como error, no como errata", () => {
    expect(grade(nikKafea, "eu", "nik kafe bat nahi dun").kind).toBe("wrong");
  });
  it("acepta la traducción al castellano con sujeto opcional", () => {
    expect(grade(nikKafea, "es", "Quiero un café")).toEqual({ kind: "correct" });
  });
  it("propone la primera traducción expandida cuando falla al castellano", () => {
    expect(grade(nikKafea, "es", "quiero un té")).toEqual({ kind: "wrong", best: "yo quiero un café" });
  });
  it("trata como errata un fallo en castellano sin información de token", () => {
    expect(grade(gaurMendira, "es", "hoy boy al monte")).toEqual({ kind: "typo", expected: "voy", got: "boy" });
  });
  it("trata una respuesta incorrecta prevista como error aunque quede a distancia de errata", () => {
    const conA = Sentence.parse({
      ...gaurMendira,
      explanations: [{ wrong: "hoy voy a monte", why: "En castellano 'a' + 'el' se contrae: al monte." }],
    });
    expect(grade(conA, "es", "Hoy voy a monte")).toEqual({
      kind: "wrong",
      why: "En castellano 'a' + 'el' se contrae: al monte.",
      best: "hoy voy al monte",
    });
  });
  it("trata una respuesta vacía como error aunque la respuesta tenga una sola letra", () => {
    const y = Sentence.parse({ ...gaurMendira, es: ["y"] });
    expect(grade(y, "es", " ¿? ")).toEqual({ kind: "wrong", best: "y" });
  });
  it("no muestra otra forma cuando la respuesta es la principal", () => {
    expect(grade(nikKafea, "eu", "nik kafe bat nahi dut")).toEqual({ kind: "correct" });
    expect(grade(gaurMendira, "es", "hoy voy al monte")).toEqual({ kind: "correct" });
  });
  it("muestra la traducción principal cuando la respuesta es otra aceptada", () => {
    expect(grade(gaurMendira, "es", "voy al monte hoy")).toEqual({ kind: "correct", other: "hoy voy al monte" });
  });
  it("da la etiqueta del error previsto", () => {
    expect(grade(nikKafea, "eu", "ni kafe bat nahi dut")).toMatchObject({ kind: "wrong", tag: "ergative" });
  });
  it("acepta cualquier orden de varios trozos", () => {
    expect(grade(koadrila, "eu", "koadrilarekin afaltzen dut ostiraletan")).toEqual({
      kind: "correct",
      other: "Ostiraletan koadrilarekin afaltzen dut.",
    });
  });
});

describe("expand", () => {
  it("copia literal el texto de una alternativa con $", () => {
    expect(expand("[$& 5|5 $]")).toEqual(["$& 5", "5 $"]);
  });
  it("genera una variante por orden en {a / b}", () => {
    expect(expand("{ostiraletan / koadrilarekin afaltzen dut}")).toHaveLength(2);
  });
  it("genera seis variantes con tres trozos", () => {
    expect(expand("{a / b / c}")).toHaveLength(6);
  });
  it("no deja dobles espacios con una alternativa opcional", () => {
    expect(expand("nik [muy|] bien")).toEqual(["nik muy bien", "nik bien"]);
    expect(expand("[nik|] kafe")).toEqual(["nik kafe", "kafe"]);
  });
  it("admite alternativas dentro de un patrón de orden libre", () => {
    expect(expand("{[a|b] x / y}").sort()).toEqual(["a x y", "b x y", "y a x", "y b x"].sort());
  });
});
