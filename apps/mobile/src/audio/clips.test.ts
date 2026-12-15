import type { Exercise, Pack } from "@euskera/schema";
import { describe, expect, it } from "vitest";
import { clipOf, needsAudio, spokenOnShow } from "./clips";

const file = `${"a".repeat(64)}.wav`;
const audio = { engine: "falso-1", placeholder: true, publishable: false, pending: [], voices: { maider: { credit: "x" } }, clips: { s_hotz: { file, voice: "maider" } } } as unknown as Pack["audio"];
const ex = (e: object) => e as Exercise;

describe("clipOf", () => {
  it("da el recurso empaquetado del clip de la frase", () => {
    expect(clipOf({ audio }, "s_hotz", { [file]: 7 })).toBe(7);
  });
  it("null si la frase no tiene clip, si el paquete no trae audio o si el clip no va en el binario", () => {
    expect(clipOf({ audio }, "s_otra", { [file]: 7 })).toBeNull();
    expect(clipOf({}, "s_hotz", { [file]: 7 })).toBeNull();
    expect(clipOf({ audio }, "s_hotz", {})).toBeNull();
  });
});

describe("spokenOnShow", () => {
  it("suena la frase que se escucha", () => {
    expect(spokenOnShow(ex({ kind: "listen_type", sentence: "s_a" }))).toBe("s_a");
    expect(spokenOnShow(ex({ kind: "listen_choose", sentence: "s_b", options: [] }))).toBe("s_b");
  });
  it("suena la frase en euskera que se traduce al castellano", () => {
    expect(spokenOnShow(ex({ kind: "translate", sentence: "s_a", to: "es", input: "type" }))).toBe("s_a");
    expect(spokenOnShow(ex({ kind: "choose_translation", sentence: "s_a", to: "es", options: [] }))).toBe("s_a");
  });
  it("no suena lo que sería la respuesta", () => {
    expect(spokenOnShow(ex({ kind: "translate", sentence: "s_a", to: "eu", input: "bank" }))).toBeNull();
    expect(spokenOnShow(ex({ kind: "choose_translation", sentence: "s_a", to: "eu", options: [] }))).toBeNull();
    expect(spokenOnShow(ex({ kind: "fill_blank", sentence: "s_a", blank: 0 }))).toBeNull();
    expect(spokenOnShow(ex({ kind: "complete_dialogue", turns: ["s_a", "s_b"], blankTurn: 1, options: [] }))).toBeNull();
  });
});

describe("needsAudio", () => {
  it("solo los de escucha", () => {
    expect(needsAudio(ex({ kind: "listen_type", sentence: "s_a" }))).toBe(true);
    expect(needsAudio(ex({ kind: "speak", sentence: "s_a" }))).toBe(false);
  });
});
