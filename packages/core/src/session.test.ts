import { Sentence, Unit, Word, type GrammarTag } from "@euskera/schema";
import { describe, expect, it } from "vitest";
import { derive } from "./derive";
import { eventId, instant, parseLocalDay, type ProgressEvent } from "./events";
import { writtenInstead } from "./lesson";
import { GRAMMAR_MODULES, grammarFocus, mistakesByTag, practiceSession, practiceWeights, SESSION_SIZE, type PracticeWeights } from "./session";

const tok = (t: string, tags: GrammarTag[] = []) => ({ t, lemma: t.toLowerCase(), gloss: t, tags });
const sentence = (id: string, eu: string, tags: GrammarTag[] = []) =>
  Sentence.parse({ id, eu, tokens: eu.split(" ").map((t) => tok(t, tags)), es: [id] });
const sentences = new Map(
  [
    sentence("s_kaixo", "Kaixo"),
    sentence("s_agur", "Agur"),
    sentence("s_nik", "Nik kafe", ["ergative"]),
    sentence("s_bai", "Bai"),
    sentence("s_dut", "Kafe dut", ["aux_nor_nork"]),
  ].map((s) => [s.id as string, s]),
);
const words = new Map(
  [["w_ur", "ur"], ["w_ogi", "ogi"], ["w_ardo", "ardo"]].map(([id, lemma]) => Word.parse({ id, lemma, gloss: lemma, pos: "noun" })).map((w) => [w.id as string, w]),
);
const tr = (s: string) => ({ kind: "translate", sentence: s, to: "eu", input: "type" });
const unit = Unit.parse({
  id: "u", cefr: "A1", situation: "s", title: "t",
  guide: { body: "b", keySentences: [], grammar: [] },
  lessons: [
    { id: "l1", kind: "lesson", newWords: [], exercises: [tr("s_kaixo"), tr("s_agur"), { kind: "speak", sentence: "s_kaixo" }] },
    { id: "l2", kind: "lesson", newWords: [], exercises: [tr("s_nik"), tr("s_bai"), { kind: "match_pairs", words: ["w_ur", "w_ogi", "w_ardo"] }] },
    { id: "l3", kind: "lesson", newWords: [], exercises: [tr("s_dut")] },
  ],
});

let n = 0;
const answer = (d: string, verdict: "correct" | "wrong", w: string[], tags: GrammarTag[] = []): ProgressEvent => ({
  id: eventId(`e${n++}`), day: parseLocalDay(d), at: instant(Date.parse(`${d}T12:00:00Z`)), type: "answer", verdict, words: w, tags,
});
const today = parseLocalDay("2027-01-10");
const session = (log: ProgressEvent[], weights: PracticeWeights, size?: number, focus?: ReadonlyMap<GrammarTag, number>) =>
  practiceSession({ units: [unit], sentences, words, cards: derive(log, today, instant(0)).srs, today, weights, size, focus })
    .map((p) => `${p.unit}/${p.lesson}#${p.index}`);

const smart = practiceWeights("smart");

describe("practiceSession: el generador de sesiones de práctica", () => {
  it("sin nada practicado no hay sesión", () => {
    expect(session([], smart)).toEqual([]);
  });

  it("el repaso inteligente trae lo que vence hoy, lo más olvidado primero, y nada de lo que aún no toca", () => {
    const log = [
      answer("2027-01-09", "correct", ["kaixo"]), // peldaño 1: vence el 10
      answer("2027-01-10", "wrong", ["agur"]), // fallada hoy: vence hoy, fuerza 0
      answer("2027-01-10", "correct", ["bai"]), // acertada hoy: vence mañana
    ];
    expect(session(log, smart)).toEqual(["u/l1#1", "u/l1#0"]);
  });

  it("una frase sale una sola vez aunque tenga varios ejercicios, y lo que la app no muestra no entra", () => {
    const log = [answer("2027-01-10", "wrong", ["kaixo"])];
    expect(session(log, smart)).toEqual(["u/l1#0"]);
    const cards = derive(log, today, instant(0)).srs;
    const onlySpeak = practiceSession({ units: [unit], sentences, words, cards, today, weights: smart, keep: (e) => e.kind === "speak" });
    expect(onlySpeak.map((p) => p.index)).toEqual([2]);
    // Sin habla, el de habla pasa a escritura y ya no lo deja fuera un `keep` que solo quiere habla.
    const noSpeaking = practiceSession({ units: [unit], sentences, words, cards, today, weights: smart, keep: (e) => e.kind !== "speak", swap: writtenInstead({ listening: false, speaking: true }) });
    expect(noSpeaking.map((p) => `${p.index}:${p.exercise.kind}`)).toEqual(["0:translate"]);
  });

  it("el emparejamiento cuenta por sus palabras y las estructuras por su etiqueta", () => {
    const log = [answer("2027-01-10", "wrong", ["ogi"]), answer("2027-01-10", "wrong", [], ["ergative"])];
    expect(session(log, smart)).toEqual(["u/l2#0", "u/l2#2"]);
  });

  it("no pasa del tamaño de la sesión", () => {
    const log = ["kaixo", "agur", "bai", "ogi"].map((w) => answer("2027-01-10", "wrong", [w]));
    expect(session(log, smart, 2)).toHaveLength(2);
    expect(SESSION_SIZE).toBeGreaterThanOrEqual(5);
  });

  it("la práctica personalizada mezcla debilidades y repaso: trae también lo que aún no vence", () => {
    const log = [
      answer("2027-01-02", "wrong", ["bai"]), answer("2027-01-09", "correct", ["bai"]), answer("2027-01-10", "correct", ["bai"]), // fallada antes, ya no vence hoy
      answer("2027-01-10", "correct", ["kaixo"]), // no vence y nunca se falló
    ];
    expect(session(log, smart)).toEqual([]);
    expect(session(log, practiceWeights("personal", "vivir"))).toEqual(["u/l2#1", "u/l1#0"]);
  });

  it("el motivo cambia el peso de las estructuras frente a las palabras", () => {
    const log = [answer("2027-01-10", "wrong", ["ogi"]), answer("2027-01-10", "wrong", [], ["ergative"])];
    expect(practiceWeights("personal", "trabajo").structures).toBeGreaterThan(practiceWeights("personal", "familia").structures);
    expect(session(log, practiceWeights("personal", "trabajo"))[0]).toBe("u/l2#0");
    expect(session(log, practiceWeights("personal", "familia"))[0]).toBe("u/l2#2");
  });
});

describe("mistakesByTag: los fallos agrupados por etiqueta gramatical", () => {
  it("cuenta solo las respuestas falladas, por etiqueta, de más a menos y a igualdad en el orden del esquema", () => {
    const log = [
      answer("2027-01-08", "wrong", ["nik"], ["ergative", "aux_nor_nork"]),
      answer("2027-01-09", "wrong", ["nik"], ["ergative"]),
      answer("2027-01-09", "correct", ["nik"], ["ergative", "allative"]),
      answer("2027-01-10", "wrong", ["etxera"], ["allative"]),
      answer("2027-01-10", "wrong", ["kaixo"]), // sin etiqueta: no es un fallo de gramática
    ];
    expect(mistakesByTag(log)).toEqual([
      { tag: "ergative", count: 2 },
      { tag: "allative", count: 1 },
      { tag: "aux_nor_nork", count: 1 },
    ]);
  });

  it("sin fallos de gramática no hay grupos", () => {
    expect(mistakesByTag([answer("2027-01-10", "correct", ["nik"], ["ergative"]), answer("2027-01-10", "wrong", ["kaixo"])])).toEqual([]);
  });
});

describe("práctica de errores y de gramática: el generador con foco en etiquetas", () => {
  const personal = practiceWeights("personal");

  it("quien falla el ergativo recibe una sesión de ergativo, sin lo demás que haya fallado", () => {
    const log = [
      answer("2027-01-10", "wrong", ["nik", "kafe"], ["ergative"]),
      answer("2027-01-10", "wrong", ["agur"]),
      answer("2027-01-10", "correct", ["kafe", "dut"], ["aux_nor_nork"]),
    ];
    const focus = new Map(mistakesByTag(log).map(({ tag, count }) => [tag, count]));
    expect(session(log, personal, undefined, focus)).toEqual(["u/l2#0"]);
  });

  it("la etiqueta más fallada va primero", () => {
    const log = [
      answer("2027-01-09", "wrong", ["kafe", "dut"], ["aux_nor_nork"]),
      answer("2027-01-10", "wrong", ["kafe", "dut"], ["aux_nor_nork"]),
      answer("2027-01-10", "wrong", ["nik", "kafe"], ["ergative"]),
    ];
    const focus = new Map(mistakesByTag(log).map(({ tag, count }) => [tag, count]));
    expect(session(log, personal, undefined, focus)).toEqual(["u/l3#0", "u/l2#0"]);
  });

  it("un módulo de gramática trae lo ya visto con sus etiquetas aunque no se haya fallado ni venza", () => {
    const log = [
      answer("2027-01-10", "correct", ["nik", "kafe"], ["ergative"]),
      answer("2027-01-10", "correct", ["kafe", "dut"], ["aux_nor_nork"]),
    ];
    expect(session(log, smart)).toEqual([]);
    expect(session(log, personal, undefined, grammarFocus("ergative"))).toEqual(["u/l2#0"]);
    expect(session(log, personal, undefined, grammarFocus("auxiliaries"))).toEqual(["u/l3#0"]);
    expect(session(log, personal, undefined, grammarFocus("word_order"))).toEqual([]);
  });

  it("lo nunca practicado no entra aunque tenga la etiqueta, ni una frase de la que solo se conoce alguna palabra", () => {
    expect(session([answer("2027-01-10", "wrong", ["agur"])], personal, undefined, grammarFocus("ergative"))).toEqual([]);
    const someWords = [answer("2027-01-10", "wrong", ["kafe", "dut"], ["aux_nor_nork"])]; // «nik» aún no se ha visto
    expect(session(someWords, personal, undefined, grammarFocus("ergative"))).toEqual([]);
  });

  it("los módulos cubren ergativo, auxiliares, casos y orden sin repetir etiquetas", () => {
    expect(Object.keys(GRAMMAR_MODULES)).toEqual(["ergative", "auxiliaries", "cases", "word_order"]);
    expect(GRAMMAR_MODULES.auxiliaries).toEqual(expect.arrayContaining(["aux_nor", "aux_nor_nork", "aux_nor_nori_nork"]));
    const all = Object.values(GRAMMAR_MODULES).flat();
    expect(new Set(all).size).toBe(all.length);
  });
});
