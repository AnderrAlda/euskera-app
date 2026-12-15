/// <reference types="node" />
import { readFileSync } from "node:fs";
import { Sentence, Word } from "@euskera/schema";
import { describe, expect, it } from "vitest";
import { gradeSaying, gradeSpeech, speechCer, speechFold } from "./speech";

const nikKafea = Sentence.parse({
  id: "s_nik_kafea",
  eu: "Nik kafe bat nahi dut.",
  tokens: [{ t: "Nik", lemma: "ni", gloss: "yo" }, { t: "kafe", lemma: "kafe", gloss: "café" }],
  es: ["quiero un café"],
  euAccepted: ["[nik|] kafe bat nahi dut"],
  explanations: [{ wrong: "ni kafe bat nahi dut", tag: "ergative", why: "Falta el ergativo." }],
});

const alaba = Sentence.parse({
  id: "s_alaba",
  eu: "Nire alabak euskaraz ikasten du eskolan.",
  tokens: [{ t: "Nire", lemma: "nire", gloss: "mi" }],
  es: ["mi hija aprende euskera en la escuela"],
  explanations: [{ wrong: "nire alaba euskaraz ikasten du eskolan", tag: "ergative", why: "Quien hace la acción lleva -k: alabak." }],
});

describe("speechFold", () => {
  it("perdona las sibilantes, la h, la b/v, los espacios y las letras repetidas salvo rr", () => {
    expect(speechFold("Zer moduz?")).toBe("sermodus");
    expect(speechFold("Hitz egin")).toBe("itsegin");
    expect(speechFold("Nik kafe")).toBe(speechFold("Ni kafe"));
    expect(speechFold("erre")).not.toBe(speechFold("ere"));
    expect(speechFold("kuadrilla")).toBe(speechFold("koadrila"));
  });

  it("no pliega tx: la app enseña la diferencia", () => {
    expect(speechFold("txakurra")).not.toBe(speechFold("tsakurra"));
  });
});

describe("gradeSpeech", () => {
  it("acepta una lectura con acento castellano", () => {
    expect(gradeSpeech(nikKafea, "nik kafe bat nai dut")).toEqual({ kind: "correct" });
    expect(speechCer("Nire alabak euskaraz ikasten du eskolan.", "nire alabak euskaras ikasten du eskolan")).toBe(0);
  });

  it("rechaza lo que se parece más al error típico y da su explicación", () => {
    expect(gradeSpeech(alaba, "nire alaba euskaras ikasten du eskolan")).toEqual({
      kind: "wrong",
      why: "Quien hace la acción lleva -k: alabak.",
      tag: "ergative",
      best: "Nire alabak euskaraz ikasten du eskolan.",
    });
  });

  it("un error que suena igual que la frase no se castiga", () => {
    expect(gradeSpeech(nikKafea, "nikafe bat nahi dut")).toEqual({ kind: "correct" });
  });

  it("rechaza por encima del umbral de 0,20 y una transcripción vacía", () => {
    expect(gradeSpeech(nikKafea, "kaixo zer moduz")).toEqual({ kind: "wrong", best: "Nik kafe bat nahi dut." });
    expect(gradeSpeech(nikKafea, "")).toEqual({ kind: "wrong", best: "Nik kafe bat nahi dut." });
  });
});

describe("gradeSaying", () => {
  const ogi = Word.parse({ id: "ogi", lemma: "ogi", gloss: "pan", pos: "noun" });
  const laguna = Word.parse({ id: "lagun", lemma: "lagun", gloss: "amigo", pos: "noun", forms: { abs: "laguna" } });
  it("acepta el lema y la forma con artículo", () => {
    expect(gradeSaying(ogi, "ogi")).toEqual({ kind: "correct" });
    expect(gradeSaying(ogi, "ogia")).toEqual({ kind: "correct" });
    expect(gradeSaying(laguna, "laguna")).toEqual({ kind: "correct" });
  });
  it("rechaza otra palabra", () => expect(gradeSaying(ogi, "kafea")).toEqual({ kind: "wrong", best: "ogi" }));
});

// Reproduce la tabla del ADR 0006 con las transcripciones medidas del juez 2 en int8 (docs/adr/evidencia/habla).
describe("veredicto con las lecturas medidas del ADR 0006", () => {
  const dir = new URL("../../../docs/adr/evidencia/", import.meta.url);
  const corpus = readFileSync(new URL("voz/corpus.txt", dir), "utf8").split("\n").filter((l) => l.trim());
  const casi = new Map<number, string[]>();
  for (const l of readFileSync(new URL("habla/casi.tsv", dir), "utf8").split("\n"))
    if (l.trim() && !l.startsWith("#")) {
      const [i, wrong] = l.split("\t");
      casi.set(Number(i), [...(casi.get(Number(i)) ?? []), wrong]);
    }
  type Row = { tipo: "correcta" | "casi"; acento: "suave" | "fuerte"; ref: string; leido: string; hyp: string };
  const rows: Row[] = JSON.parse(readFileSync(new URL("habla/out/medida-juez2_int8.json", dir), "utf8")).filas;
  const sentence = (ref: string) =>
    Sentence.parse({
      id: "s_x",
      eu: ref,
      tokens: [{ t: "x", lemma: "x", gloss: "x" }],
      es: ["x"],
      explanations: (casi.get(corpus.indexOf(ref)) ?? []).map((wrong) => ({ wrong, why: "error típico" })),
    });
  const accepted = (r: Row) => gradeSpeech(sentence(r.ref), r.hyp).kind === "correct";

  it("acepta 57 de 60 lecturas correctas con acento suave y 55 de 60 con acento fuerte", () => {
    const ok = rows.filter((r) => r.tipo === "correcta");
    expect(ok.filter((r) => r.acento === "suave" && accepted(r))).toHaveLength(57);
    expect(ok.filter((r) => r.acento === "fuerte" && accepted(r))).toHaveLength(55);
  });

  it("rechaza las 44 lecturas con un error que se oye", () => {
    const audible = rows.filter((r) => r.tipo === "casi" && speechCer(r.ref, r.leido) > 0);
    expect(audible).toHaveLength(44);
    expect(audible.filter(accepted)).toEqual([]);
  });
});
