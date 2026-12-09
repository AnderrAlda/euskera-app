// Elegir la traducción entre varias opciones; la corrección compara con la opción marcada como correcta.
import { gradeChoice, shown } from "@euskera/core";
import { useState } from "react";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { Prompt } from "./Prompt";
import type { ExerciseProps } from "./types";

export function ChooseTranslation({ exercise, sentences, locked, onAnswer }: ExerciseProps<"choose_translation">) {
  const [choice, setChoice] = useState<number | null>(null);
  const sentence = sentences.get(exercise.sentence)!;
  const toEu = exercise.to === "eu";

  return (
    <>
      <Prompt instruction="Elige la traducción" text={toEu ? shown(sentence.es[0]) : sentence.eu} eu={!toEu} tokens={toEu ? undefined : sentence.tokens} />
      {exercise.options.map((o, i) => (
        <Card key={o.text} testID={`option-${i}`} selected={choice === i} eu={toEu} onPress={locked ? undefined : () => setChoice(i)}>
          <Text eu={toEu}>{o.text}</Text>
        </Card>
      ))}
      {!locked && (
        <Button testID="check" label="Comprobar" disabled={choice === null} onPress={() => choice !== null && onAnswer(gradeChoice(exercise.options, choice))} />
      )}
    </>
  );
}
