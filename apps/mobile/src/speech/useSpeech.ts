// Graba hasta 5 s con el micrófono y pasa la grabación al reconocedor (ADR 0006). La voz no sale del teléfono.
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from "expo-audio";
import { useEffect, useRef, useState } from "react";
import { recognizer } from "./recognizer";

export const MAX_SECONDS = 5;

export type SpeechState =
  | { kind: "idle" }
  | { kind: "recording" }
  | { kind: "listening" }
  | { kind: "heard"; transcript: string }
  | { kind: "error"; message: string };

const NO_MIC = "Para hablar, la app necesita el micrófono. Actívalo en los ajustes del teléfono.";
const NOT_HEARD = "No he podido oírte. Prueba otra vez.";

export function useSpeech(onTranscript: (transcript: string) => void) {
  const [state, setState] = useState<SpeechState>({ kind: "idle" });
  const recording = useRef(false);
  const busy = useRef(false); // entre pulsar «Hablar» y empezar a grabar: un doble toque no prepara dos grabaciones
  const alive = useRef(true);
  const latest = useRef(onTranscript);
  useEffect(() => {
    latest.current = onTranscript;
  });
  // Al salir del ejercicio se descarta lo que llegue después: una transcripción tardía no responde a otro ejercicio.
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (recording.current) void setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
      recording.current = false;
    };
  }, []);

  // Se llega aquí al parar a mano o al cumplirse los 5 s; solo cuenta la primera vez.
  const finish = (uri: string | null) => {
    if (!recording.current) return;
    recording.current = false;
    void setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
    const engine = recognizer();
    if (!uri || !engine) return setState({ kind: "error", message: NOT_HEARD });
    setState({ kind: "listening" });
    engine.transcribe(uri).then(
      (transcript) => {
        if (!alive.current) return;
        // Silencio: se pide repetir en lugar de contar un fallo.
        if (!transcript.trim()) return setState({ kind: "error", message: NOT_HEARD });
        setState({ kind: "heard", transcript });
        latest.current(transcript);
      },
      () => alive.current && setState({ kind: "error", message: NOT_HEARD }),
    );
  };

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY, (status) => {
    if (status.isFinished) finish(status.url);
    else if (status.hasError) finish(null);
  });

  const start = async () => {
    if (busy.current || recording.current) return;
    busy.current = true;
    try {
      if (!(await requestRecordingPermissionsAsync()).granted) return setState({ kind: "error", message: NO_MIC });
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      await recorder.prepareToRecordAsync();
      recording.current = true;
      recorder.record({ forDuration: MAX_SECONDS });
      setState({ kind: "recording" });
    } catch {
      recording.current = false;
      setState({ kind: "error", message: NO_MIC });
    } finally {
      busy.current = false;
    }
  };

  const stop = async () => {
    try {
      await recorder.stop();
      finish(recorder.uri);
    } catch {
      finish(null);
    }
  };

  return { state, start, stop };
}
