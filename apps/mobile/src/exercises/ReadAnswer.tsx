// Leer y responder: un texto corto en euskera (cartel, aviso, mensaje, menú o artículo) y una pregunta en castellano.
import { gradeChoice } from "@euskera/core";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { useTheme } from "../ui/theme";
import { Text } from "../ui/Text";
import { radius, space } from "../ui/tokens";
import type { ExerciseProps } from "./types";

const GENRE = { sign: "Cartel", notice: "Aviso", message: "Mensaje", menu: "Menú", article: "Artículo" } as const;

export function ReadAnswer({ exercise, locked, onAnswer }: ExerciseProps<"read_answer">) {
  const { colors } = useTheme();
  const [choice, setChoice] = useState<number | null>(null);

  return (
    <>
      <Text variant="label" color="textMuted">Lee y responde</Text>
      <View testID="reading" style={[styles.reading, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text variant="caption" color="textMuted">{GENRE[exercise.text.genre]}</Text>
        <Text variant="heading" eu>{exercise.text.eu}</Text>
      </View>
      <Text testID="prompt" variant="title" accessibilityRole="header">{exercise.question}</Text>
      {exercise.options.map((o, i) => (
        <Card key={o.text} testID={`option-${i}`} selected={choice === i} onPress={locked ? undefined : () => setChoice(i)}>
          <Text>{o.text}</Text>
        </Card>
      ))}
      {!locked && (
        <Button testID="check" label="Comprobar" disabled={choice === null} onPress={() => choice !== null && onAnswer(gradeChoice(exercise.options, choice))} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  reading: { borderWidth: 2, borderRadius: radius.md, padding: space.lg, gap: space.xs },
});
