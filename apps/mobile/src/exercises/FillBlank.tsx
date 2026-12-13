// Completar el hueco: la frase en euskera con una palabra que falta. Con opciones se elige; sin ellas se escribe,
// y se corrige como la frase entera (errata, error previsto con su explicación).
import { gap, gradeBlank, gradeChoice, shown } from "@euskera/core";
import { useState } from "react";
import { StyleSheet, TextInput } from "react-native";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { useTheme } from "../ui/theme";
import { fontFamily, radius, space, type } from "../ui/tokens";
import { Prompt } from "./Prompt";
import type { ExerciseProps } from "./types";

export function FillBlank({ exercise, sentences, locked, onAnswer }: ExerciseProps<"fill_blank">) {
  const { colors } = useTheme();
  const sentence = sentences.get(exercise.sentence)!;
  const { before, after } = gap(sentence, exercise.blank);
  const options = exercise.options;
  const [choice, setChoice] = useState<number | null>(null);
  const [text, setText] = useState("");
  const filled = options ? (choice === null ? "" : options[choice].text) : text.trim();
  const check = () => onAnswer(options ? gradeChoice(options, choice!) : gradeBlank(sentence, exercise.blank, text));

  return (
    <>
      <Prompt instruction="Completa la frase" text={`${before}${filled || "____"}${after}`} eu />
      <Text color="textMuted">{shown(sentence.es[0])}</Text>
      {options ? (
        options.map((o, i) => (
          <Card key={o.text} testID={`option-${i}`} selected={choice === i} eu onPress={locked ? undefined : () => setChoice(i)}>
            <Text eu>{o.text}</Text>
          </Card>
        ))
      ) : (
        <TextInput
          testID="answer-input"
          accessibilityLabel="La palabra que falta"
          {...({ lang: "eu" } as object)}
          value={text}
          onChangeText={setText}
          editable={!locked}
          autoCapitalize="none"
          autoCorrect={false}
          onSubmitEditing={() => !locked && text.trim() && check()}
          placeholder="Escribe aquí"
          placeholderTextColor={colors.textMuted}
          style={[styles.input, type.body, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
        />
      )}
      {!locked && <Button testID="check" label="Comprobar" disabled={!filled} onPress={check} />}
    </>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 48, borderWidth: 2, borderRadius: radius.md, paddingHorizontal: space.lg, fontFamily },
});
