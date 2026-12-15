// Reproduce los clips del paquete incluido en la app, sin red (P18). Un solo reproductor para toda la app:
// una frase nueva corta la anterior. Solo se llama desde efectos o manejadores (el render estático web no tiene audio).
import type { Pack } from "@euskera/schema";
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import { useMemo } from "react";
import { bundled } from "../course/bundled";
import { clips } from "../course/packs/audio";
import { clipFiles, clipOf } from "./clips";

let player: AudioPlayer | null = null;

function playSource(source: number) {
  try {
    if (!player) {
      // Un ejercicio de escucha tiene que sonar aunque el iPhone esté en silencio.
      void setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
      player = createAudioPlayer(source);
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
  try {
    player?.pause();
  } catch {}
}

/** Lo que reciben los ejercicios: si una frase tiene clip y hacerla sonar. */
export type SentenceAudio = { has: (sentenceId: string) => boolean; play: (sentenceId: string) => void };

export function sentenceAudio(pack: Pack): SentenceAudio {
  const files = clipFiles(pack, bundled.ok ? bundled.pack : null);
  return {
    has: (id) => clipOf(files, id, clips) !== null,
    play: (id) => {
      const source = clipOf(files, id, clips);
      if (source !== null) playSource(source);
    },
  };
}

export const useSentenceAudio = (pack: Pack) => useMemo(() => sentenceAudio(pack), [pack]);
