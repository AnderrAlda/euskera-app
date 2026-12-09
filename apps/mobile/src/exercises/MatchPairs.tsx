// Emparejar: cada palabra en euskera con su significado. Una pareja acertada queda fijada; un fallo se marca
// en rojo hasta el siguiente toque y cuenta. Al completar todas, el ejercicio se corrige solo.
import { matchPairs, matchVerdict, shuffled, type Pair } from "@euskera/core";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";
import { Prompt } from "./Prompt";
import { Tile } from "./Tile";
import type { ExerciseProps } from "./types";

type Side = "eu" | "es";

export function MatchPairs({ exercise, words, locked, onAnswer }: ExerciseProps<"match_pairs">) {
  const pairs = useMemo(() => matchPairs(exercise.words.map((w) => words.get(w)!), exercise.form), [exercise, words]);
  const columns = useMemo(
    () => ({ eu: shuffled(pairs, `${exercise.words.join()}/eu`), es: shuffled(pairs, `${exercise.words.join()}/es`) }),
    [pairs, exercise.words],
  );
  const [chosen, setChosen] = useState<{ side: Side; id: string } | null>(null);
  const [wrong, setWrong] = useState<{ eu: string; es: string } | null>(null);
  // Lo último que pasó, en texto: no depende del color y el lector lo anuncia (región viva).
  const [status, setStatus] = useState("");
  const [done, setDone] = useState<string[]>([]);
  const [mistakes, setMistakes] = useState(0);

  const byId = (id: string) => pairs.find((p) => p.id === id)!;
  const tap = (side: Side, id: string) => {
    setWrong(null);
    setStatus("");
    if (!chosen || chosen.side === side) return setChosen(chosen?.side === side && chosen.id === id ? null : { side, id });
    setChosen(null);
    if (chosen.id !== id) {
      const pair = side === "eu" ? { eu: id, es: chosen.id } : { eu: chosen.id, es: id };
      setMistakes(mistakes + 1);
      setStatus(`«${byId(pair.eu).eu}» y «${byId(pair.es).es}» no son pareja.`);
      return setWrong(pair);
    }
    const now = [...done, id];
    setDone(now);
    setStatus(`«${byId(id).eu}» es «${byId(id).es}».`);
    if (now.length === pairs.length) onAnswer(matchVerdict(pairs, mistakes));
  };

  const column = (side: Side, list: Pair[]) => (
    <View role="group" aria-label={side === "eu" ? "Euskera" : "Castellano"} style={styles.column}>
      {list.map((p) => (
        <Tile
          key={p.id}
          testID={`pair-${side}-${p.id}`}
          label={p[side]}
          accessibilityLabel={done.includes(p.id) ? `${p[side]}, emparejada` : undefined}
          eu={side === "eu"}
          toggle
          state={done.includes(p.id) ? "done" : wrong?.[side] === p.id ? "wrong" : chosen?.side === side && chosen.id === p.id ? "selected" : "idle"}
          onPress={locked ? undefined : () => tap(side, p.id)}
        />
      ))}
    </View>
  );

  return (
    <>
      <Prompt instruction="Empareja cada palabra con su significado" text="Toca una palabra y luego su pareja" eu={false} />
      <View style={styles.columns}>
        {column("eu", columns.eu)}
        {column("es", columns.es)}
      </View>
      <View testID="match-status" accessibilityLiveRegion="polite" aria-live="polite">
        {status !== "" && <Text color={wrong ? "danger" : "textMuted"}>{status}</Text>}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  columns: { flexDirection: "row", gap: space.md },
  column: { flex: 1, gap: space.sm },
});
