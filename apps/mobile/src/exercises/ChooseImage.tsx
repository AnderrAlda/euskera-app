// Elegir la imagen de una palabra en euskera. Las opciones son palabras del léxico; la correcta es la del enunciado.
import { gradeChoice } from "@euskera/core";
import type { Word } from "@euskera/schema";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";
import { Prompt } from "./Prompt";
import type { ExerciseProps } from "./types";

// Pictogramas provisionales hasta que P70 traiga las ilustraciones propias del paquete.
const PICTOS: Record<string, string> = { img_etxe: "🏠", img_mendi: "⛰️", img_kafe: "☕", img_ogi: "🍞" };

export function ChooseImage({ exercise, words, locked, onAnswer }: ExerciseProps<"choose_image">) {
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
              <Picture word={w} />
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

/** La imagen de la palabra con su significado en castellano debajo, que es también lo que oye el lector de pantalla. */
function Picture({ word }: { word: Word }) {
  const picto = word.image && PICTOS[word.image];
  return (
    <View style={styles.picture} aria-label={word.gloss}>
      {picto ? <Text style={styles.picto} aria-hidden>{picto}</Text> : null}
      <Text variant="body" aria-hidden>{word.gloss}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
  cell: { flexGrow: 1, flexBasis: 120 },
  picture: { alignItems: "center", gap: space.sm },
  picto: { fontSize: 48, lineHeight: 60 },
});
