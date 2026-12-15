import { afterEach, describe, expect, it } from "vitest";
import { needsRecognizer, recognizer, setRecognizer } from "./recognizer";

describe("reconocedor", () => {
  afterEach(() => setRecognizer(null));

  it("no hay hasta que se instala el motor", async () => {
    expect(recognizer()).toBeNull();
    setRecognizer({ transcribe: async () => "kaixo" });
    expect(await recognizer()!.transcribe("file:///x.m4a")).toBe("kaixo");
  });

  it("solo lo necesitan los ejercicios de habla", () => {
    expect(needsRecognizer({ kind: "speak", sentence: "s_x" } as never)).toBe(true);
    expect(needsRecognizer({ kind: "say_image", word: "ogi" } as never)).toBe(true);
    expect(needsRecognizer({ kind: "listen_type", sentence: "s_x" } as never)).toBe(false);
  });
});
