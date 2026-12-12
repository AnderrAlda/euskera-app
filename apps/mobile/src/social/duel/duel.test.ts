import { describe, expect, it } from "vitest";
import pack from "../../course/packs/A1.json";
import { DUEL_OPTIONS, DUEL_SIZE, duelQuestions, mergeAnswers, nextQuestion, score, type Answer } from "./duel";

const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const duel = { challenger: "ane", opponent: "jon", questions: duelQuestions(pack as never, seeded(7)) };
const ans = (player: string, q: number, correct: boolean, ms: number): Answer => ({ player, q, correct, ms });

describe("duelos (P52)", () => {
  it("cinco preguntas distintas con cuatro opciones distintas y la clave entre ellas", () => {
    for (let s = 1; s < 50; s++) {
      const qs = duelQuestions(pack as never, seeded(s));
      expect(qs).toHaveLength(DUEL_SIZE);
      expect(new Set(qs.map((q) => q.prompt)).size).toBe(DUEL_SIZE);
      for (const q of qs) {
        expect(q.options).toHaveLength(DUEL_OPTIONS);
        expect(new Set(q.options).size).toBe(DUEL_OPTIONS);
        expect(q.answer).toBeGreaterThanOrEqual(0);
        expect(q.answer).toBeLessThan(DUEL_OPTIONS);
      }
    }
  });

  it("la clave es la traducción de lo preguntado", () => {
    const glosses = new Map((pack as never as { words: { lemma: string; gloss: string }[] }).words.map((w) => [w.lemma, w.gloss]));
    for (const q of duel.questions) if (glosses.has(q.prompt)) expect(q.options[q.answer]).toBe(glosses.get(q.prompt));
  });

  it("sin resultado hasta que los dos terminan; gana quien más acierta", () => {
    const answers = [0, 1, 2, 3, 4].flatMap((q) => [ans("ane", q, q !== 0, 1000), ans("jon", q, q > 1, 500)]);
    expect(score(duel, answers.slice(0, 9), "ane")).toMatchObject({ done: false, outcome: null, me: { answered: 5, correct: 4 }, them: { answered: 4 } });
    expect(score(duel, answers, "ane")).toMatchObject({ done: true, outcome: "win", me: { correct: 4, ms: 5000 }, them: { correct: 3, ms: 2500 } });
    expect(score(duel, answers, "jon").outcome).toBe("lose");
  });

  it("con los mismos aciertos gana quien tardó menos, y si no, empate", () => {
    const answers = (msJon: number) => [0, 1, 2, 3, 4].flatMap((q) => [ans("ane", q, true, 1000), ans("jon", q, true, msJon)]);
    expect(score(duel, answers(900), "ane").outcome).toBe("lose");
    expect(score(duel, answers(900), "jon").outcome).toBe("win");
    expect(score(duel, answers(1000), "jon").outcome).toBe("tie");
  });

  it("la siguiente pregunta es la primera sin responder", () => {
    expect(nextQuestion(duel, [], "ane")).toBe(0);
    expect(nextQuestion(duel, [ans("ane", 0, true, 1), ans("jon", 1, true, 1)], "ane")).toBe(1);
    expect(nextQuestion(duel, [0, 1, 2, 3, 4].map((q) => ans("ane", q, true, 1)), "ane")).toBeNull();
  });

  it("una relectura vieja no quita una respuesta ya mandada", () => {
    const local = [ans("ane", 0, true, 1), ans("ane", 1, false, 2)];
    const stale = [ans("ane", 0, true, 1), ans("jon", 0, true, 3)];
    expect(mergeAnswers(local, stale)).toHaveLength(3);
    expect(nextQuestion(duel, mergeAnswers(local, stale), "ane")).toBe(2);
  });
});
