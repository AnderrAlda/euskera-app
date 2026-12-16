import type { Conversation, Sentence, WorldScene } from "@euskera/schema";
import { describe, expect, it } from "vitest";
import { bundled } from "../../course/bundled";
import { openTalk, reply } from "../dialogue/dialogue";
import { mission, reachedIn } from "./scene";

const scene = {
  id: "sc", place: "Azoka", background: "img",
  hotspots: [{ id: "h1", character: "maddi", conversation: "c1" }, { id: "h2", character: "karim", conversation: "c2" }],
  mission: [{ goal: "Manzanas", doneAt: "c1#n_end" }, { goal: "Pan", doneAt: "c2#n_end" }],
} as unknown as WorldScene;

describe("misión de la escena", () => {
  it("sin nada recorrido no hay ningún objetivo cumplido", () => {
    expect(mission(scene, new Set())).toEqual({ goals: [{ goal: "Manzanas", done: false }, { goal: "Pan", done: false }], done: false });
  });

  it("un objetivo se cumple al llegar a su nodo; la misión, cuando se cumplen todos y en cualquier orden", () => {
    expect(mission(scene, new Set(["c2#n_end"])).goals.map((g) => g.done)).toEqual([false, true]);
    expect(mission(scene, new Set(["c2#n_end", "c1#n_start", "c1#n_end"])).done).toBe(true);
  });

  it("el nodo de otra conversación con el mismo id no cuenta", () => {
    expect(mission(scene, new Set(["c3#n_end"])).goals.every((g) => !g.done)).toBe(true);
  });

  it("`reachedIn` da los nodos recorridos de una charla como `conv#nodo`", () => {
    const s = (id: string) => ({ id, eu: id, tokens: [], es: [id], euAccepted: [], explanations: [] }) as unknown as Sentence;
    const sentences = new Map(["a", "b"].map((id) => [id, s(id)]));
    const conv = {
      id: "c1", cefr: "A1", title: "t", character: "maddi", start: "n_start",
      nodes: [{ id: "n_start", says: "a", replies: [{ sentence: "b", next: "n_end" }] }, { id: "n_end", says: "a", replies: [] }],
    } as unknown as Conversation;
    expect(reachedIn(conv, openTalk(conv, sentences))).toEqual(["c1#n_start"]);
    expect(reachedIn(conv, reply(conv, openTalk(conv, sentences), 0, sentences))).toEqual(["c1#n_start", "c1#n_end"]);
  });
});

describe("la escena del mercado del paquete", () => {
  it("tiene tres personajes distintos y una misión por cada uno, alcanzable por algún camino", () => {
    if (!bundled.ok) throw new Error(bundled.error);
    const { scenes, conversations } = bundled.pack;
    const azoka = scenes.find((x) => x.id === "sc_azoka");
    expect(azoka).toBeDefined();
    expect(new Set(azoka!.hotspots.map((h) => h.character)).size).toBe(3);
    for (const m of azoka!.mission) {
      const [convId, nodeId] = m.doneAt.split("#");
      expect(azoka!.hotspots.some((h) => h.conversation === convId)).toBe(true);
      expect(conversations.find((c) => c.id === convId)?.nodes.some((n) => n.id === nodeId)).toBe(true);
    }
  });
});
