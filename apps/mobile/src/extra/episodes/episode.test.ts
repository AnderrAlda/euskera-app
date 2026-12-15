import type { AudioEpisode, Exercise, Sentence } from "@euskera/schema";
import { describe, expect, it } from "vitest";
import { bundled } from "../../course/bundled";
import { episodeQuestions, episodeSegments, radio, type Radio } from "./episode";

const sentence = (id: string) => ({ id, eu: id, tokens: [{ t: id, lemma: id, gloss: id, tags: [] }], es: [id], euAccepted: [], explanations: [] }) as unknown as Sentence;
const sentences = new Map(["a", "b", "c"].map((id) => [id, sentence(id)]));
const listen = { kind: "listen_choose", sentence: "a", options: [] } as unknown as Exercise;
const choose = { kind: "choose_translation", sentence: "b", to: "es", options: [] } as unknown as Exercise;
const episode = { id: "e", cefr: "A1", title: "e", segments: ["a", "zz", "b", "c"], questions: [listen, choose] } as unknown as AudioEpisode;

describe("episodeSegments", () => {
  it("devuelve las frases del programa en orden y se salta las que no existen", () => {
    expect(episodeSegments(episode, sentences).map((s) => s.id)).toEqual(["a", "b", "c"]);
  });
});

describe("episodeQuestions", () => {
  it("deja las preguntas que se pueden plantear, tras pasar por `swap`", () => {
    expect(episodeQuestions(episode, () => true)).toEqual([listen, choose]);
    expect(episodeQuestions(episode, (e) => e.kind !== "listen_choose")).toEqual([choose]);
    const written = { kind: "translate", sentence: "a", to: "eu" } as unknown as Exercise;
    expect(episodeQuestions(episode, () => true, (e) => (e.kind === "listen_choose" ? written : null))).toEqual([written]);
  });
});

describe("radio", () => {
  const start: Radio = { at: 0, playing: false };
  it("al terminar un segmento sonando pasa al siguiente y sigue sonando", () => {
    expect(radio({ at: 0, playing: true }, { ended: 0 }, 3)).toEqual({ at: 1, playing: true });
  });
  it("al terminar el último segmento el programa acaba (at = total) y deja de sonar", () => {
    expect(radio({ at: 2, playing: true }, { ended: 2 }, 3)).toEqual({ at: 3, playing: false });
  });
  it("un final de clip con el programa en pausa no mueve nada", () => {
    expect(radio({ at: 1, playing: false }, { ended: 1 }, 3)).toEqual({ at: 1, playing: false });
  });
  it("el final tardío del clip de otra parte (tras siguiente o anterior) no mueve nada", () => {
    expect(radio({ at: 2, playing: true }, { ended: 1 }, 3)).toEqual({ at: 2, playing: true });
  });
  it("play y pause solo cambian si suena", () => {
    expect(radio(start, "play", 3)).toEqual({ at: 0, playing: true });
    expect(radio({ at: 1, playing: true }, "pause", 3)).toEqual({ at: 1, playing: false });
  });
  it("siguiente y anterior se mueven sin salirse y mantienen si suena", () => {
    expect(radio({ at: 1, playing: true }, "next", 3)).toEqual({ at: 2, playing: true });
    expect(radio({ at: 2, playing: true }, "next", 3)).toEqual({ at: 3, playing: false });
    expect(radio({ at: 0, playing: true }, "prev", 3)).toEqual({ at: 0, playing: true });
    expect(radio({ at: 2, playing: false }, "prev", 3)).toEqual({ at: 1, playing: false });
  });
  it("con el programa acabado, play vuelve a empezar desde el principio", () => {
    expect(radio({ at: 3, playing: false }, "play", 3)).toEqual({ at: 0, playing: true });
  });
});

describe("el paquete A1", () => {
  it("trae un episodio de muestra con segmentos y preguntas que existen", () => {
    expect(bundled.ok).toBe(true);
    if (!bundled.ok) return;
    const pack = bundled.pack;
    const all = new Map(pack.sentences.map((s) => [s.id as string, s]));
    expect(pack.episodes.length).toBeGreaterThan(0);
    for (const ep of pack.episodes) {
      expect(ep.title).not.toBe("");
      expect(episodeSegments(ep, all)).toHaveLength(ep.segments.length);
      expect(episodeQuestions(ep, () => true).length).toBeGreaterThan(0);
    }
  });
});
