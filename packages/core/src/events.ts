import type { Cefr, GrammarTag } from "@euskera/schema";
import type { Verdict } from "./grade";

/** "YYYY-MM-DD" en la zona local del dispositivo donde ocurrió el evento. */
export type LocalDay = string & { readonly __brand: "LocalDay" };
export type EventId = string & { readonly __brand: "EventId" };
/** Milisegundos desde la época Unix. */
export type Instant = number & { readonly __brand: "Instant" };

export type ShopItem = "shield" | "streak_repair" | "xp_boost" | "lives_refill";
/** Una prenda del avatar (P39): `avatar:<id>` del catálogo de avatar.ts. */
export type AvatarPiece = `avatar:${string}`;

/** Lo que el dispositivo registra; `id`, `day` y `at` los pone el registro al guardarlo. */
export type EventBody =
  // `xp` es el XP base; `combo` es la racha de aciertos seguidos más larga de la lección.
  | { type: "lesson_done"; lesson: string /* lessonKey(unidad, lección): «u_a1_01/l1» */; xp: number; perfect: boolean; combo: number }
  // Las palabras (por lema) y las etiquetas que practicó la respuesta; el veredicto vale para todas.
  // `practice`: la respuesta es de una sesión de práctica (P27/P28), donde fallar no cuesta vidas.
  | { type: "answer"; verdict: Verdict["kind"]; words: string[]; tags: GrammarTag[]; practice?: true }
  // `coins` es el precio que vio el usuario, congelado en el evento.
  | { type: "spend"; item: ShopItem | AvatarPiece; coins: number }
  // Un ejercicio que el usuario cree incorrecto, o un mensaje de la ayuda (P82: con `topic` y sin `exercise`;
  // sin `topic` es «contenido»). No cambia el progreso.
  | { type: "report"; exercise?: ExerciseRef; topic?: ReportTopic; text: string }
  // Reclamar el premio de la misión `quest` del día `questDay`; `coins` es el premio que vio el usuario.
  | { type: "quest_claim"; quest: string; questDay: LocalDay; coins: number }
  // Resultado de la prueba de nivel (P22): el nivel MCER y la unidad del camino donde empieza. Vale la última.
  | { type: "placement"; cefr: Cefr; unit: string }
  // Abrir un cofre del camino (P36): `chest` es «unit:<unidad>»; `coins`, el premio que vio el usuario.
  | { type: "chest_open"; chest: string; coins: number }
  // Terminar una sesión de práctica: devuelve una vida (#126).
  | { type: "practice_done" }
  // Vestir al avatar (P39): lo que se lleva en cada hueco. Vale el último; lo que no se tiene se ignora.
  | { type: "outfit"; wear: { head: string | null; top: string; extra: string | null } }
  // Elegir la meta diaria (P34): el XP al día, que vale desde el día del evento. Vale el último de cada día.
  | { type: "goal"; xp: number }
  // Comprar monedas con dinero (P68): `pack` es el producto de la tienda, `coins` lo que daba al comprarlo y
  // `transaction`, el id de la transacción de la tienda; la misma transacción solo cuenta una vez.
  | { type: "coin_purchase"; pack: string; coins: number; transaction: string }
  // Reiniciar el progreso (P43): lo anterior sigue en el registro (ADR 0005), pero no cuenta para nada.
  | { type: "reset" };

/** De qué trata un reporte; la tabla public.reports admite estos mismos (migración de P82). */
export const REPORT_TOPICS = ["contenido", "app", "cuenta", "idea", "otro"] as const;
export type ReportTopic = (typeof REPORT_TOPICS)[number];

/** Un ejercicio concreto: la versión del paquete, la lección (lessonKey) y su posición en `lesson.exercises`. */
export type ExerciseRef = { version: string; lesson: string; index: number };

export type ProgressEvent = { id: EventId; day: LocalDay; at: Instant } & EventBody;

/** Lo que cuenta: los eventos posteriores al último reinicio (por instante; a igualdad, por id). Sin reinicio, todo. */
export function sinceReset<E extends ProgressEvent>(events: readonly E[]): readonly E[] {
  let last: E | null = null;
  for (const e of events) if (e.type === "reset" && (!last || after(e, last))) last = e;
  return last ? events.filter((e) => after(e, last)) : events;
}

/** Sin duplicados (por id) y desde el último reinicio: lo que cuenta del registro. */
export const counted = (log: readonly ProgressEvent[]) => sinceReset([...new Map(log.map((e) => [e.id, e])).values()]);

const after = (a: ProgressEvent, b: ProgressEvent) => a.at > b.at || (a.at === b.at && a.id > b.id);

export const eventId = (s: string) => s as EventId;
export const instant = (ms: number) => ms as Instant;

export function parseLocalDay(s: string): LocalDay {
  const ms = Date.parse(`${s}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== s)
    throw new Error(`día local no válido: ${s}`);
  return s as LocalDay;
}

export const addDays = (day: LocalDay, n: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10) as LocalDay;
