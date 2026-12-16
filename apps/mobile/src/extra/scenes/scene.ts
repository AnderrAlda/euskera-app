// Mundo explorable (P58): una escena es un lugar con varios personajes, cada uno con su conversación guiada, y una
// misión. Cada objetivo se cumple al llegar a un nodo concreto de una conversación (`doneAt: "conv#nodo"`). Puro.
import type { Conversation, WorldScene } from "@euskera/schema";
import type { Talk } from "../dialogue/dialogue";

/** Los nodos recorridos en una charla, con la forma de `doneAt`. */
export const reachedIn = (conv: Conversation, talk: Talk): string[] => talk.seen.map((n) => `${conv.id}#${n}`);

/** Qué objetivos están cumplidos con lo recorrido hasta ahora; la misión, cuando lo están todos (en cualquier orden). */
export function mission(scene: WorldScene, reached: ReadonlySet<string>): { goals: { goal: string; done: boolean }[]; done: boolean } {
  const goals = scene.mission.map((m) => ({ goal: m.goal, done: reached.has(m.doneAt) }));
  return { goals, done: goals.every((g) => g.done) };
}
