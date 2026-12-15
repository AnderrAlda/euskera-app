// El modo de la sesión de audio, en un solo sitio. En iOS `setAudioModeAsync` sustituye el modo entero: un campo que
// no se manda vuelve a su valor por defecto (p. ej. `playsInSilentMode: false`, y el interruptor de silencio callaría
// los ejercicios de escucha). Por eso aquí se guarda el modo completo y se manda siempre entero.
import { type AudioMode, setAudioModeAsync } from "expo-audio";

type Mode = Pick<AudioMode, "playsInSilentMode" | "shouldPlayInBackground" | "allowsRecording">;

// Un ejercicio de escucha tiene que sonar aunque el iPhone esté en silencio.
let mode: Mode = { playsInSilentMode: true, shouldPlayInBackground: false, allowsRecording: false };

/** Cambia parte del modo y aplica el modo entero. */
export function setAudioMode(patch: Partial<Mode>): Promise<void> {
  mode = { ...mode, ...patch };
  return setAudioModeAsync(mode);
}
