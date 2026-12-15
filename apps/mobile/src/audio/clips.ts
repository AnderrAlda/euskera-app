// Qué clip suena y cuándo (P18). Puro: el mapa de recursos empaquetados entra como argumento.
import type { Exercise, Pack } from "@euskera/schema";

/** Nombre del clip (`<sha256>.wav`) → recurso del binario (lo que devuelve `require`). */
export type ClipMap = Readonly<Record<string, number>>;

type WithAudio = Pick<Pack, "audio" | "sentences">;
const spokenText = (s: Pack["sentences"][number]) => s.spoken ?? s.eu;

/**
 * Frase → nombre del clip. Un paquete descargado puede no traer audio (el de relleno no se publica, y su versión ya no es
 * la del incluido): entonces vale el clip del paquete incluido para la misma frase si dice exactamente lo mismo.
 */
export function clipFiles(pack: WithAudio, included: WithAudio | null): ReadonlyMap<string, string> {
  const same = new Map((included?.sentences ?? []).map((s) => [s.id as string, spokenText(s)]));
  const files = new Map<string, string>();
  for (const s of pack.sentences) {
    const own = pack.audio?.clips[s.id];
    const fallback = same.get(s.id) === spokenText(s) ? included?.audio?.clips[s.id] : undefined;
    const file = (own ?? fallback)?.file;
    if (file) files.set(s.id, file);
  }
  return files;
}

/** El recurso del clip de una frase, o null si no hay clip o no va en el binario (sin red no hay otro sitio). */
export function clipOf(files: ReadonlyMap<string, string>, sentenceId: string, map: ClipMap): number | null {
  const file = files.get(sentenceId);
  return (file ? map[file] : undefined) ?? null;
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
