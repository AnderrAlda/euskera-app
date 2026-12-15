// Qué clip suena y cuándo (P18). Puro: el mapa de recursos empaquetados entra como argumento.
import type { Exercise, Pack, SentenceId } from "@euskera/schema";

/** Nombre del clip (`<sha256>.wav`) → recurso del binario (lo que devuelve `require`). */
export type ClipMap = Readonly<Record<string, number>>;

/** El recurso del clip de una frase, o null si el paquete no trae audio para ella o el clip no va en el binario (sin red no hay otro sitio). */
export function clipOf(pack: Pick<Pack, "audio">, sentenceId: string, map: ClipMap): number | null {
  const clip = pack.audio?.clips[sentenceId as SentenceId];
  return (clip && map[clip.file]) ?? null;
}

/** Los ejercicios de escucha no se pueden hacer sin su clip. */
export const needsAudio = (e: Exercise): e is Extract<Exercise, { kind: "listen_type" | "listen_choose" }> =>
  e.kind === "listen_type" || e.kind === "listen_choose";

/**
 * La frase en euskera que suena al mostrarse el ejercicio: la que se escucha o la que se lee para traducirla al castellano.
 * Nunca la respuesta: traducir al euskera, completar un hueco o un diálogo no suenan, porque dirían lo que hay que escribir.
 */
export function spokenOnShow(e: Exercise): string | null {
  if (needsAudio(e)) return e.sentence;
  if ((e.kind === "translate" || e.kind === "choose_translation") && e.to === "es") return e.sentence;
  return null;
}
