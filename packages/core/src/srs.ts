// Repetición espaciada (ADR 0005): una tarjeta por palabra y por etiqueta gramatical, derivada de los eventos `answer`.
import type { GrammarTag } from "@euskera/schema";
import { addDays, type LocalDay, type ProgressEvent } from "./events";

export type ItemKey = `word:${string}` | `tag:${GrammarTag}`;

/** `strength` va de 0 (recién fallada) a 1 (último peldaño); `due` es el primer día en que toca repasarla. */
export type SrsCard = { step: number; due: LocalDay; strength: number; lapses: number };

// Días hasta el siguiente repaso en cada peldaño. El peldaño 0 vence el mismo día: lo fallado vuelve enseguida.
const LADDER = [0, 1, 3, 7, 16, 35, 80, 180];
const TOP = LADDER.length - 1;

function review(card: SrsCard | undefined, day: LocalDay, passed: boolean): SrsCard {
  const lapses = (card?.lapses ?? 0) + (passed ? 0 : 1);
  // Acertar antes de la fecha no demuestra que se recuerde a más distancia: la tarjeta se queda en su peldaño.
  const step = !passed ? 0 : !card ? 1 : day >= card.due ? Math.min(card.step + 1, TOP) : card.step;
  return { step, due: addDays(day, LADDER[step]), strength: step / TOP, lapses };
}

export function srs(log: readonly ProgressEvent[]): Map<ItemKey, SrsCard> {
  // Varias respuestas del mismo día a la misma tarjeta son un solo repaso, fallido si alguna falló.
  // Así el resultado no depende del orden en que llegan los eventos de un mismo día.
  const reviews = new Map<LocalDay, Map<ItemKey, boolean>>();
  for (const e of log) {
    if (e.type !== "answer") continue;
    const day = reviews.get(e.day) ?? reviews.set(e.day, new Map()).get(e.day)!;
    const passed = e.verdict !== "wrong";
    for (const key of [...e.words.map((w) => `word:${w}` as const), ...e.tags.map((t) => `tag:${t}` as const)])
      day.set(key, (day.get(key) ?? true) && passed);
  }
  const cards = new Map<ItemKey, SrsCard>();
  for (const day of [...reviews.keys()].sort())
    for (const [key, passed] of reviews.get(day)!) cards.set(key, review(cards.get(key), day, passed));
  return cards;
}
