// Elegir la imagen de una palabra en euskera. Las opciones son palabras del léxico; la correcta es la del enunciado.
import { gradeChoice } from "@euskera/core";
import type { Word } from "@euskera/schema";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";
import { Prompt } from "./Prompt";
import type { ExerciseProps } from "./types";

export function ChooseImage({ exercise, words, images, locked, onAnswer }: ExerciseProps<"choose_image">) {
  const [choice, setChoice] = useState<number | null>(null);
  const word = words.get(exercise.word)!;
  const options = exercise.options.map((id) => words.get(id)!);
  const graded = options.map((w) => ({ text: w.gloss, correct: w.id === word.id }));

  return (
    <>
      <Prompt instruction="Elige la imagen" text={word.lemma} eu />
      <View style={styles.grid}>
        {options.map((w, i) => (
          <View key={w.id} style={styles.cell}>
            <Card testID={`option-${i}`} selected={choice === i} onPress={locked ? undefined : () => setChoice(i)}>
              <Picture word={w} svg={w.image && images.get(w.image)} />
            </Card>
          </View>
        ))}
      </View>
      {!locked && (
        <Button testID="check" label="Comprobar" disabled={choice === null} onPress={() => choice !== null && onAnswer(gradeChoice(graded, choice))} />
      )}
    </>
  );
}

/** La ilustración de la palabra con su significado en castellano debajo, que es también lo que oye el lector de pantalla. */
export function Picture({ word, svg }: { word: Word; svg?: string }) {
  return (
    <View style={styles.picture} aria-label={word.gloss}>
      {svg ? (
        <View testID={`illustration-${word.image}`} aria-hidden>
          <SvgXml xml={svg} width={ILLUSTRATION} height={ILLUSTRATION} />
        </View>
      ) : null}
      <Text variant="body" aria-hidden>{word.gloss}</Text>
    </View>
  );
}

const ILLUSTRATION = 96;

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
  cell: { flexGrow: 1, flexBasis: 120 },
  picture: { alignItems: "center", gap: space.sm },
});
