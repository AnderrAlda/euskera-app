// Cofres (roadmap P36): uno al terminar una lección perfecta y otro al final de cada unidad del camino.
import type { EventBody, EventId, ProgressEvent } from "./events";
import { isRequired, type LessonStatus } from "./path";
import { pick } from "./quests";
import type { Lesson } from "@euskera/schema";

export const RULES_CHESTS = {
  // Premios posibles en monedas; la semilla elige uno de forma estable.
  COINS: [5, 10, 15, 20, 30],
} as const;

const MAX_COINS = Math.max(...RULES_CHESTS.COINS);

/** El premio de un cofre: siempre el mismo para la misma semilla, en cualquier dispositivo. */
export const chestCoins = (seed: string): number => RULES_CHESTS.COINS[pick(`chest:${seed}`, RULES_CHESTS.COINS.length)]!;

/** Una lección perfecta abre un cofre sembrado con el id de su evento; si no es perfecta, no hay cofre. */
export const lessonChest = (lesson: { id: EventId; perfect: boolean }) => (lesson.perfect ? chestCoins(lesson.id) : null);

export type ChestStatus = "locked" | "ready" | "opened";

/** El cofre al final de una unidad: se puede abrir cuando todas sus lecciones obligatorias están hechas (no saltadas). */
export function unitChest(
  unit: { id: string; lessons: readonly { kind: Lesson["kind"]; status: LessonStatus }[] },
  opened: ReadonlyMap<string, number>,
): { status: ChestStatus; coins: number | null } {
  const coins = opened.get(`unit:${unit.id}`);
  if (coins !== undefined) return { status: "opened", coins };
  const done = unit.lessons.filter((l) => isRequired(l.kind)).every((l) => l.status === "done");
  return { status: done ? "ready" : "locked", coins: null };
}

/** El evento que abre el cofre de la unidad; el premio queda congelado en él. */
export const openChest = (unit: string, seed: string): EventBody => ({ type: "chest_open", chest: `unit:${unit}`, coins: chestCoins(seed) });

/** Vale el primer evento de cada cofre en orden canónico, y solo si su premio no pasa del máximo de la tabla. */
export function chests(events: readonly ProgressEvent[]) {
  const opened = new Map<string, number>();
  const valid = new Set<EventId>();
  const opens = events
    .filter((e) => e.type === "chest_open")
    .sort((a, b) => (a.day !== b.day ? (a.day < b.day ? -1 : 1) : a.at - b.at || (a.id < b.id ? -1 : 1)));
  for (const e of opens) {
    if (opened.has(e.chest) || !Number.isInteger(e.coins) || e.coins < 0 || e.coins > MAX_COINS) continue;
    opened.set(e.chest, e.coins);
    valid.add(e.id);
  }
  return { opened: opened as ReadonlyMap<string, number>, valid: valid as ReadonlySet<EventId> };
}
