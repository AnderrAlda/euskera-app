// Programa de audio (P56): episodios cortos con formato de radio local y preguntas al final. Aquí solo lo puro:
// qué segmentos suenan, qué preguntas se plantean y cómo avanza el reproductor.
import type { AudioEpisode, Exercise, Sentence } from "@euskera/schema";

/** Los segmentos del programa en orden (las frases que faltan en el paquete se saltan). */
export function episodeSegments(episode: AudioEpisode, sentences: ReadonlyMap<string, Sentence>): Sentence[] {
  return episode.segments.flatMap((id) => sentences.get(id) ?? []);
}

/**
 * Las preguntas del final. Pasan por `swap` (escucha o habla desactivadas, ver `writtenInstead`) y se quitan si no se
 * pueden plantear (sin pantalla, sin reconocedor o sin el clip).
 */
export function episodeQuestions(
  episode: AudioEpisode,
  canAsk: (e: Exercise) => boolean,
  swap: (e: Exercise) => Exercise | null = (e) => e,
): Exercise[] {
  return episode.questions.flatMap((q) => {
    const e = swap(q);
    return e && canAsk(e) ? [e] : [];
  });
}

/** El reproductor: el segmento en el que está (`at === total` es programa acabado) y si suena. */
export type Radio = { at: number; playing: boolean };
/** `ended` lleva la parte cuyo clip acabó: si entretanto se cambió de parte, ese final llega tarde y no cuenta. */
export type RadioAction = "play" | "pause" | "next" | "prev" | { ended: number };

export function radio(state: Radio, action: RadioAction, total: number): Radio {
  if (typeof action === "object") {
    if (!state.playing || action.ended !== state.at) return state;
    return state.at + 1 < total ? { at: state.at + 1, playing: true } : { at: total, playing: false };
  }
  switch (action) {
    case "play":
      return { at: state.at >= total ? 0 : state.at, playing: true };
    case "pause":
      return { ...state, playing: false };
    case "next":
      return state.at + 1 < total ? { ...state, at: state.at + 1 } : { at: total, playing: false };
    case "prev":
      return { ...state, at: Math.max(state.at - 1, 0) };
  }
}
