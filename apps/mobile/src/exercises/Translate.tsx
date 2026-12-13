// Traducir: escribiendo (`input: "type"`) o con el banco de fichas (`input: "bank"`).
import { grade, shown } from "@euskera/core";
import { useState } from "react";
import { StyleSheet, TextInput } from "react-native";
import { Button } from "../ui/Button";
import { useTheme } from "../ui/theme";
import { fontFamily, radius, space, type } from "../ui/tokens";
import { Prompt } from "./Prompt";
import { TranslateBank } from "./TranslateBank";
import type { ExerciseProps } from "./types";

export function Translate(props: ExerciseProps<"translate">) {
  return props.exercise.input === "bank" ? <TranslateBank {...props} /> : <TranslateType {...props} />;
}

function TranslateType({ exercise, sentences, locked, onAnswer }: ExerciseProps<"translate">) {
  const { colors } = useTheme();
  const [text, setText] = useState("");
  const sentence = sentences.get(exercise.sentence)!;
  const toEu = exercise.to === "eu";
  const check = () => onAnswer(grade(sentence, exercise.to, text));

  return (
    <>
      <Prompt
        instruction={toEu ? "Escribe en euskera" : "Escribe en castellano"}
        text={toEu ? shown(sentence.es[0]) : sentence.eu}
        eu={!toEu}
        tokens={toEu ? undefined : sentence.tokens}
      />
      <TextInput
        testID="answer-input"
        accessibilityLabel={toEu ? "Tu traducción al euskera" : "Tu traducción al castellano"}
        {...(toEu ? ({ lang: "eu" } as object) : null)}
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

const styles = StyleSheet.create({
  input: { minHeight: 96, borderWidth: 2, borderRadius: radius.md, padding: space.lg, textAlignVertical: "top", fontFamily },
});
