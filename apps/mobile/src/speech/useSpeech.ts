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
  const latest = useRef(onTranscript);
  useEffect(() => {
    latest.current = onTranscript;
  });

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
        setState({ kind: "heard", transcript });
        latest.current(transcript);
      },
      () => setState({ kind: "error", message: NOT_HEARD }),
    );
  };

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY, (status) => {
    if (status.isFinished) finish(status.url);
    else if (status.hasError) finish(null);
  });

  const start = async () => {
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
