// Hablar (P32): leer en voz alta la frase (`speak`) o decir en euskera lo que muestra la imagen (`say_image`).
// El veredicto es el del ADR 0006 (`gradeSpeech`): perdona el acento castellano, no la gramática.
import { gradeSaying, gradeSpeech, type Verdict } from "@euskera/core";
import { StyleSheet, View } from "react-native";
import { useSpeech } from "../speech/useSpeech";
import { Button } from "../ui/Button";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";
import { Picture } from "./ChooseImage";
import { Prompt } from "./Prompt";
import type { ExerciseProps } from "./types";

export function Speak({ exercise, sentences, audio, locked, onAnswer }: ExerciseProps<"speak">) {
  const sentence = sentences.get(exercise.sentence)!;
  return (
    <>
      <Prompt instruction="Lee en voz alta" text={sentence.eu} eu tokens={sentence.tokens} />
      {audio.has(sentence.id) && <Button testID="listen" variant="secondary" label="Escuchar" onPress={() => audio.play(sentence.id)} />}
      <Microphone locked={locked} grade={(t) => gradeSpeech(sentence, t)} onAnswer={onAnswer} />
    </>
  );
}

export function SayImage({ exercise, words, images, locked, onAnswer }: ExerciseProps<"say_image">) {
  const word = words.get(exercise.word)!;
  return (
    <>
      <Text variant="label" color="textMuted">Di en euskera lo que ves</Text>
      <Picture word={word} svg={word.image && images.get(word.image)} />
      {locked && <Text testID="prompt" variant="title" eu accessibilityRole="header">{word.lemma}</Text>}
      <Microphone locked={locked} grade={(t) => gradeSaying(word, t)} onAnswer={onAnswer} />
    </>
  );
}

function Microphone({ locked, grade, onAnswer }: { locked: boolean; grade: (transcript: string) => Verdict; onAnswer: (v: Verdict) => void }) {
  const { state, start, stop } = useSpeech((transcript) => onAnswer(grade(transcript)));
  const label = state.kind === "error" ? "Probar otra vez" : "Hablar";
  return (
    <View style={styles.mic} aria-live="polite">
      {state.kind === "heard" && (
        <Text testID="heard" color="textMuted">
          Se oyó: <Text eu>«{state.transcript || "…"}»</Text>
        </Text>
      )}
      {state.kind === "error" && <Text testID="speak-error" color="textMuted">{state.message}</Text>}
      {state.kind === "recording" && <Text testID="recording" color="textMuted">Grabando…</Text>}
      {state.kind === "listening" && <Text color="textMuted">Escuchando…</Text>}
      {!locked && state.kind === "recording" && <Button testID="speak-stop" label="Parar" onPress={() => void stop()} />}
      {!locked && (state.kind === "idle" || state.kind === "error") && (
        <Button testID="speak-start" label={label} accessibilityLabel={`${label}: graba tu voz, hasta 5 segundos`} onPress={() => void start()} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ mic: { gap: space.md } });
