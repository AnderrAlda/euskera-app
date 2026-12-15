// Adaptador del reconocimiento de voz (ADR 0006): de una grabación a lo que se oyó, en euskera y sin red.
// El motor (wav2vec2 int8 con ONNX Runtime) se instala aquí cuando su modelo está descargado. Hasta entonces no hay
// reconocedor y los ejercicios de habla se saltan (ver `playable`).
import type { Exercise } from "@euskera/schema";

export type Recognizer = {
  /** `uri`: la grabación (archivo en el móvil, `blob:` en web). Devuelve la transcripción, "" si no se oyó nada. */
  transcribe(uri: string): Promise<string>;
};

// La ranura global permite instalar el motor antes de que cargue la app (en web, el e2e pone uno de prueba).
type Slot = { __speechRecognizer?: Recognizer | null };

export const recognizer = (): Recognizer | null => (globalThis as Slot).__speechRecognizer ?? null;

export function setRecognizer(r: Recognizer | null) {
  (globalThis as Slot).__speechRecognizer = r;
}

export const needsRecognizer = (e: Exercise) => e.kind === "speak" || e.kind === "say_image";
