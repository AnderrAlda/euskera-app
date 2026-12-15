import type { ItemKey, LocalDay, SrsCard } from "@euskera/core";
import type { Pack } from "@euskera/schema";
import { describe, expect, it } from "vitest";
import { cardRound, learnedWords } from "./words";

const day = (d: string) => d as LocalDay;
const tok = (t: string, lemma: string) => ({ t, lemma, gloss: "", tags: [] });
const sentence = (id: string, eu: string, tokens: ReturnType<typeof tok>[]) =>
  ({ id, eu, tokens, es: ["x"], euAccepted: [], explanations: [] }) as unknown as Pack["sentences"][number];

const pack = {
  words: [
    { id: "etxe", lemma: "etxe", gloss: "casa", pos: "noun", forms: { abs: "etxea", ines: "etxean", alla: "etxera" }, image: "img_etxe" },
    { id: "mendi", lemma: "mendi", gloss: "monte", pos: "noun", forms: {} },
    { id: "kafe", lemma: "kafe", gloss: "café", pos: "noun", forms: {} },
    { id: "ogi", lemma: "ogi", gloss: "pan", pos: "noun", forms: {} },
  ],
  sentences: [
    sentence("s_long", "Etxean nago gaur goizean.", [tok("Etxean", "etxe"), tok("nago", "egon"), tok("gaur", "gaur"), tok("goizean", "goiz")]),
    sentence("s_short", "Etxera noa.", [tok("Etxera", "etxe"), tok("noa", "joan")]),
    sentence("s_mendi", "Mendian nago.", [tok("Mendian", "mendi"), tok("nago", "egon")]),
    sentence("s_etxean", "Etxean.", [tok("Etxean.", "etxe")]),
    sentence("s_kafe", "Kafe bat.", [tok("Kafe", "kafe"), tok("bat", "bat")]),
  ],
} as unknown as Pick<Pack, "words" | "sentences">;

const cardsOf = (entries: Record<string, [strength: number, due: string]>) =>
  new Map(Object.entries(entries).map(([w, [strength, due]]) => [`word:${w}` as ItemKey, { step: 0, lapses: 0, strength, due: day(due) } as SrsCard]));

describe("learnedWords", () => {
  const cards = cardsOf({ etxe: [3 / 7, "2026-12-10"], egon: [1 / 7, "2026-12-02"], mendi: [0, "2026-12-03"], kafe: [1 / 7, "2026-12-04"] });
  const withClip = new Set(["s_long", "s_short", "s_mendi"]);
  const list = learnedWords(pack, cards, (id) => withClip.has(id));

  it("solo trae las palabras del léxico practicadas, de la más débil a la más fuerte", () => {
    expect(list.map((w) => w.lemma)).toEqual(["mendi", "kafe", "etxe"]);
    expect(list[0].strength).toBe(0);
    expect(list[2].strength).toBeGreaterThan(list[1].strength);
  });

  it("enseña las formas más usadas en el curso y completa con las del léxico", () => {
    expect(list.find((w) => w.lemma === "etxe")!.forms).toEqual(["etxean", "etxera", "etxea"]);
    expect(list.find((w) => w.lemma === "mendi")!.forms).toEqual(["mendian"]);
  });

  it("su audio de contexto es la frase con clip más corta que la usa, o ninguna", () => {
    expect(list.find((w) => w.lemma === "etxe")!.example).toBe("s_short");
    expect(list.find((w) => w.lemma === "kafe")!.example).toBeNull();
  });
});

describe("cardRound", () => {
  const learned = learnedWords(
    pack,
    cardsOf({ etxe: [1 / 7, "2026-12-02"], kafe: [1 / 7, "2026-12-02"], mendi: [2 / 7, "2026-12-08"] }),
    () => false,
  );

  it("empieza por lo que toca repasar hoy, con tres significados y uno solo correcto", () => {
    const round = cardRound(learned, pack.words, day("2026-12-05"));
    expect(round.map((c) => c.word.lemma)).toEqual(["etxe", "kafe", "mendi"]);
    for (const [i, c] of round.entries()) {
      expect(c.options).toHaveLength(3);
      expect(new Set(c.options).size).toBe(3);
      expect(c.options[c.correct]).toBe(c.word.gloss);
      expect(c.correct).toBe(i % 3);
    }
  });

  it("lo que vence hoy va antes aunque sea más fuerte que lo que no vence", () => {
    const mixed = learnedWords(pack, cardsOf({ etxe: [0, "2026-12-09"], mendi: [4 / 7, "2026-12-05"] }), () => false);
    expect(mixed.map((w) => w.lemma)).toEqual(["etxe", "mendi"]);
    expect(cardRound(mixed, pack.words, day("2026-12-05")).map((c) => c.word.lemma)).toEqual(["mendi", "etxe"]);
  });

  it("una ronda tiene como mucho seis tarjetas", () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ ...learned[0], id: `w${i}`, lemma: `w${i}` }));
    expect(cardRound(many, pack.words, day("2026-12-05"))).toHaveLength(6);
  });

  it("se corta al tamaño de la ronda y es vacía sin palabras o sin significados que ofrecer", () => {
    expect(cardRound(learned, pack.words, day("2026-12-05"), 2)).toHaveLength(2);
    expect(cardRound([], pack.words, day("2026-12-05"))).toEqual([]);
    expect(cardRound(learned, pack.words.slice(0, 2), day("2026-12-05"))).toEqual([]);
  });
});
