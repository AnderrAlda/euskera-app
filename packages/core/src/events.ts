import type { GrammarTag } from "@euskera/schema";
import type { Verdict } from "./grade";

/** "YYYY-MM-DD" en la zona local del dispositivo donde ocurrió el evento. */
export type LocalDay = string & { readonly __brand: "LocalDay" };
export type EventId = string & { readonly __brand: "EventId" };

/** Lo que el dispositivo registra; `id` y `day` los pone el registro al guardarlo. */
export type EventBody =
  | { type: "lesson_done"; lesson: string; xp: number }
  // Las palabras (por lema) y las etiquetas que practicó la respuesta; el veredicto vale para todas.
  | { type: "answer"; verdict: Verdict["kind"]; words: string[]; tags: GrammarTag[] };

export type ProgressEvent = { id: EventId; day: LocalDay } & EventBody;

export const eventId = (s: string) => s as EventId;

export function parseLocalDay(s: string): LocalDay {
  const ms = Date.parse(`${s}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== s)
    throw new Error(`día local no válido: ${s}`);
  return s as LocalDay;
}

export const addDays = (day: LocalDay, n: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10) as LocalDay;
