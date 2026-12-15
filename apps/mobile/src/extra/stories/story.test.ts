import type { Exercise, Pack, Sentence, Story } from "@euskera/schema";
import { describe, expect, it } from "vitest";
import { bundled } from "../../course/bundled";
import { shelves, storySteps } from "./story";

const sentence = (id: string) => ({ id, eu: id, tokens: [{ t: id, lemma: id, gloss: id, tags: [] }], es: [id], euAccepted: [], explanations: [] }) as unknown as Sentence;
const sentences = new Map(["a", "b"].map((id) => [id, sentence(id)]));
const listen = { kind: "listen_type", sentence: "a" } as Exercise;
const choose = { kind: "choose_translation", sentence: "b", to: "es", options: [{ text: "b", correct: true }, { text: "x", correct: false }] } as Exercise;
const story = (id: string, cefr: Story["cefr"]) => ({ id, cefr, title: id, cast: [], beats: [{ line: "a" }, { ask: listen }, { line: "b" }, { ask: choose }] }) as unknown as Story;

describe("storySteps", () => {
  it("cuenta las líneas y las preguntas en orden", () => {
    expect(storySteps(story("s", "A1"), sentences, () => true).map((s) => s.kind)).toEqual(["line", "ask", "line", "ask"]);
  });

  it("salta las preguntas que no se pueden plantear, nunca las líneas", () => {
    const steps = storySteps(story("s", "A1"), sentences, (e) => e.kind !== "listen_type");
    expect(steps).toEqual([{ kind: "line", sentence: sentences.get("a") }, { kind: "line", sentence: sentences.get("b") }, { kind: "ask", exercise: choose }]);
  });

  it("cambia la pregunta por su versión escrita o la quita si así lo pide `swap`", () => {
    const written = { kind: "translate", sentence: "a", to: "eu", input: "type", extraTiles: [] } as unknown as Exercise;
    const swap = (e: Exercise) => (e.kind === "listen_type" ? written : e.kind === "choose_translation" ? null : e);
    expect(storySteps(story("s", "A1"), sentences, () => true, swap).filter((s) => s.kind === "ask")).toEqual([{ kind: "ask", exercise: written }]);
  });
});

describe("shelves", () => {
  it("separa las historias avanzadas (B1 y B2) de las demás, en su orden", () => {
    const pack = { stories: [story("a1", "A1"), story("b1", "B1"), story("a2", "A2"), story("b2", "B2")] } as unknown as Pack;
    const { stories, advanced } = shelves(pack);
    expect(stories.map((s) => s.id)).toEqual(["a1", "a2"]);
    expect(advanced.map((s) => s.id)).toEqual(["b1", "b2"]);
  });

  it("el paquete A1 trae la historia de muestra con preguntas entre sus líneas", () => {
    if (!bundled.ok) throw new Error(bundled.error);
    const { pack } = bundled;
    const [sample] = shelves(pack).stories;
    expect(sample?.id).toBe("st_txokoa");
    const kinds = storySteps(sample!, new Map(pack.sentences.map((s) => [s.id as string, s])), () => true).map((s) => s.kind);
    expect(kinds.filter((k) => k === "ask").length).toBeGreaterThanOrEqual(2);
    expect(kinds[0]).toBe("line");
  });
});
