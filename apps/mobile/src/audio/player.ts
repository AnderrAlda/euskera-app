// Reproduce los clips del paquete incluido en la app, sin red (P18). Un solo reproductor para toda la app:
// una frase nueva corta la anterior. Solo se llama desde efectos o manejadores (el render estático web no tiene audio).
import type { Pack } from "@euskera/schema";
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import { useMemo } from "react";
import { bundled } from "../course/bundled";
import { clips } from "../course/packs/audio";
import { clipFiles, clipOf } from "./clips";

let player: AudioPlayer | null = null;
// Lo que hay que hacer cuando acabe el clip que suena (el programa de audio encadena así sus segmentos). Cada frase
// nueva lo sustituye y callar lo borra: solo avisa el clip que se pidió el último.
let onEnd: (() => void) | null = null;

function playSource(source: number, then?: () => void) {
  onEnd = then ?? null;
  try {
    if (!player) {
      // Un ejercicio de escucha tiene que sonar aunque el iPhone esté en silencio.
      void setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
      player = createAudioPlayer(source);
      player.addListener("playbackStatusUpdate", (status) => {
        if (!status.didJustFinish || !onEnd) return;
        const next = onEnd;
        onEnd = null;
        next();
      });
    } else {
      // Sin pausar, `replace` reanuda él solo lo que sonaba y la frase nueva se pediría dos veces.
      player.pause();
      player.replace(source);
    }
    void player.seekTo(0).catch(() => undefined);
    player.play();
  } catch {
    // Sin audio la lección sigue: el texto está en pantalla y los ejercicios de escucha sin clip no se plantean.
  }
}

/** Calla lo que suene (al salir de la lección). */
export function stopAudio() {
  onEnd = null;
  try {
    player?.pause();
  } catch {}
}

/**
 * Que el audio siga sonando con la app en segundo plano (iPhone bloqueado, otra app delante). Solo lo pide el programa
 * de audio mientras está abierto; los clips de las lecciones se callan al salir.
 */
export function playInBackground(on: boolean) {
  void setAudioModeAsync({ shouldPlayInBackground: on }).catch(() => undefined);
}

/** Lo que reciben los ejercicios: si una frase tiene clip y hacerla sonar (`then`, al acabar el clip). */
export type SentenceAudio = { has: (sentenceId: string) => boolean; play: (sentenceId: string, then?: () => void) => void };

export function sentenceAudio(pack: Pack): SentenceAudio {
  const files = clipFiles(pack, bundled.ok ? bundled.pack : null);
  return {
    has: (id) => clipOf(files, id, clips) !== null,
    play: (id, then) => {
      const source = clipOf(files, id, clips);
      if (source !== null) playSource(source, then);
    },
  };
}

export const useSentenceAudio = (pack: Pack) => useMemo(() => sentenceAudio(pack), [pack]);
