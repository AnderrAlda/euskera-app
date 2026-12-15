// Escuchar (P18): la frase solo suena, no se lee. `listen_type` se escribe en euskera; `listen_choose` elige lo que se oyó.
// La frase suena sola al mostrarse (LessonScreen); el botón la repite. Tras responder se ve escrita.
import { grade, gradeChoice } from "@euskera/core";
import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { useTheme } from "../ui/theme";
import { Text } from "../ui/Text";
import { fontFamily, radius, space, type } from "../ui/tokens";
import type { ExerciseProps } from "./types";

function Heard({ instruction, sentenceId, eu, locked, audio }: { instruction: string; sentenceId: string; eu: string; locked: boolean; audio: ExerciseProps<"listen_type">["audio"] }) {
  return (
    <View style={styles.heard}>
      <Text variant="label" color="textMuted">{instruction}</Text>
      <Button testID="listen" variant="secondary" label="🔊 Escuchar otra vez" accessibilityLabel="Escuchar la frase otra vez" onPress={() => audio.play(sentenceId)} />
      {locked && <Text testID="prompt" variant="title" eu accessibilityRole="header">{eu}</Text>}
    </View>
  );
}

export function ListenType({ exercise, sentences, locked, onAnswer, audio }: ExerciseProps<"listen_type">) {
  const { colors } = useTheme();
  const [text, setText] = useState("");
  const sentence = sentences.get(exercise.sentence)!;
  const check = () => onAnswer(grade(sentence, "eu", text));

  return (
    <>
      <Heard instruction="Escribe lo que oyes" sentenceId={exercise.sentence} eu={sentence.eu} locked={locked} audio={audio} />
      <TextInput
        testID="answer-input"
        accessibilityLabel="Lo que oyes, en euskera"
        {...({ lang: "eu" } as object)}
        value={text}
        onChangeText={setText}
        editable={!locked}
        autoCapitalize="sentences"
        autoCorrect={false}
        multiline
        submitBehavior="blurAndSubmit"
        onSubmitEditing={() => !locked && text.trim() && check()}
        placeholder="Escribe aquí"
        placeholderTextColor={colors.textMuted}
        style={[styles.input, type.body, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
      />
      {!locked && <Button testID="check" label="Comprobar" disabled={!text.trim()} onPress={check} />}
    </>
  );
}

export function ListenChoose({ exercise, sentences, locked, onAnswer, audio }: ExerciseProps<"listen_choose">) {
  const [choice, setChoice] = useState<number | null>(null);
  const sentence = sentences.get(exercise.sentence)!;

  return (
    <>
      <Heard instruction="Elige lo que oyes" sentenceId={exercise.sentence} eu={sentence.eu} locked={locked} audio={audio} />
      {exercise.options.map((o, i) => (
        <Card key={o.text} testID={`option-${i}`} selected={choice === i} eu onPress={locked ? undefined : () => setChoice(i)}>
          <Text eu>{o.text}</Text>
        </Card>
      ))}
      {!locked && (
        <Button testID="check" label="Comprobar" disabled={choice === null} onPress={() => choice !== null && onAnswer(gradeChoice(exercise.options, choice))} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  heard: { gap: space.sm },
  input: { minHeight: 96, borderWidth: 2, borderRadius: radius.md, padding: space.lg, textAlignVertical: "top", fontFamily },
});
