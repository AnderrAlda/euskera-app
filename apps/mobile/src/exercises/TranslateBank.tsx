// Traducir con el banco de fichas: se construye la frase tocando palabras, en el orden del euskera
// (el verbo al final). Tocar una ficha de la respuesta, o su hueco en el banco, la devuelve.
import { bankTiles, gradeTiles, shown } from "@euskera/core";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button } from "../ui/Button";
import { Text } from "../ui/Text";
import { useTheme } from "../ui/theme";
import { radius, space } from "../ui/tokens";
import { Prompt } from "./Prompt";
import { Tile } from "./Tile";
import type { ExerciseProps } from "./types";

export function TranslateBank({ exercise, sentences, locked, onAnswer }: ExerciseProps<"translate">) {
  const { colors } = useTheme();
  const sentence = sentences.get(exercise.sentence)!;
  const toEu = exercise.to === "eu";
  const tiles = useMemo(() => bankTiles(sentence, exercise.to, exercise.extraTiles), [sentence, exercise]);
  const [picked, setPicked] = useState<number[]>([]);
  const answer = picked.map((i) => tiles[i]);

  return (
    <>
      <Prompt
        instruction={toEu ? "Construye la frase en euskera" : "Construye la frase en castellano"}
        text={toEu ? shown(sentence.es[0]) : sentence.eu}
        eu={!toEu}
        tokens={toEu ? undefined : sentence.tokens}
      />
      <View
        testID="answer-tiles"
        role="group"
        aria-label="Tu respuesta"
        style={[styles.row, styles.answer, { borderColor: colors.border }]}
      >
        {picked.length === 0 && <Text color="textMuted">Toca las palabras en orden</Text>}
        {picked.map((i, at) => (
          <Tile
            key={i}
            testID={`picked-${tiles[i]}`}
            label={tiles[i]}
            eu={toEu}
            onPress={locked ? undefined : () => setPicked(picked.filter((_, k) => k !== at))}
          />
        ))}
      </View>
      <View testID="bank" role="group" aria-label="Palabras" style={styles.row}>
        {tiles.map((t, i) => (
          <Tile
            key={i}
            testID={`tile-${t}`}
            label={t}
            eu={toEu}
            toggle
            state={picked.includes(i) ? "used" : "idle"}
            onPress={locked ? undefined : () => setPicked(picked.includes(i) ? picked.filter((k) => k !== i) : [...picked, i])}
          />
        ))}
      </View>
      {!locked && (
        <Button testID="check" label="Comprobar" disabled={picked.length === 0} onPress={() => onAnswer(gradeTiles(sentence, exercise.to, answer))} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  answer: { minHeight: 64, alignItems: "center", borderBottomWidth: 2, borderRadius: radius.md, paddingVertical: space.sm },
});
