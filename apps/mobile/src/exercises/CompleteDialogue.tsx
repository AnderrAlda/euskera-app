// Completar el diálogo: los turnos con quién habla y uno en blanco; se elige la réplica que encaja.
import { gradeChoice } from "@euskera/core";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";
import type { ExerciseProps } from "./types";

export function CompleteDialogue({ exercise, sentences, characters, locked, onAnswer }: ExerciseProps<"complete_dialogue">) {
  const [choice, setChoice] = useState<number | null>(null);
  const { options } = exercise;

  return (
    <>
      <Text variant="label" color="textMuted">Completa el diálogo</Text>
      <View testID="dialogue" style={styles.dialogue}>
        {exercise.turns.map((id, i) => {
          const s = sentences.get(id)!;
          const who = s.speaker ? characters.get(s.speaker)?.name : undefined;
          const blank = i === exercise.blankTurn;
          const line = blank ? (choice === null ? "____" : options[choice].text) : s.eu;
          return (
            <View
              key={i}
              testID={`turn-${i}`}
              style={styles.turn}
              accessible
              accessibilityLabel={blank && choice === null ? `${who ? `${who}: ` : ""}en blanco` : undefined}
            >
              {who && <Text variant="label" color="textMuted">{who}</Text>}
              <Text variant={blank ? "heading" : "body"} eu>{line}</Text>
            </View>
          );
        })}
      </View>
      {options.map((o, i) => (
        <Card key={o.text} testID={`option-${i}`} selected={choice === i} eu onPress={locked ? undefined : () => setChoice(i)}>
          <Text eu>{o.text}</Text>
        </Card>
      ))}
      {!locked && (
        <Button testID="check" label="Comprobar" disabled={choice === null} onPress={() => choice !== null && onAnswer(gradeChoice(options, choice))} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  dialogue: { gap: space.md },
  turn: { gap: space.xs },
});
