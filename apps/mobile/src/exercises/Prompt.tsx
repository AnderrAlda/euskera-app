import { tokenHint, tokenSegments } from "@euskera/core";
import type { Token } from "@euskera/schema";
import { createContext, useContext, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { GRAMMAR } from "../course/guide";
import { useTheme } from "../ui/theme";
import { Text } from "../ui/Text";
import { radius, space } from "../ui/tokens";

type Props = { instruction: string; text: string; eu: boolean; tokens?: readonly Token[] };

/** Si la lección enseña las pistas de las palabras; la maestría (P24) las quita. */
export const Hints = createContext(true);

/** Enunciado común: la instrucción en castellano y la frase de partida. Con `tokens`, cada palabra se toca para ver su pista. */
export function Prompt({ instruction, text, eu, tokens: all }: Props) {
  const tokens = useContext(Hints) ? all : undefined;
  return (
    <View style={styles.prompt}>
      <Text variant="label" color="textMuted">{instruction}</Text>
      {tokens ? (
        <HintedSentence text={text} tokens={tokens} />
      ) : (
        <Text testID="prompt" variant="title" eu={eu} accessibilityRole="header">{text}</Text>
      )}
    </View>
  );
}

function HintedSentence({ text, tokens }: { text: string; tokens: readonly Token[] }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState<number | null>(null);
  const hint = open === null ? null : tokenHint(tokens[open]);

  return (
    <>
      <View testID="prompt" accessibilityRole="header" aria-label={text} style={styles.sentence}>
        {tokenSegments(text, tokens).map((s, i) =>
          s.token === undefined ? (
            <Text key={i} variant="title" eu>{s.text}</Text>
          ) : (
            <Pressable
              key={i}
              testID={`word-${s.token}`}
              role="button"
              aria-expanded={open === s.token}
              accessibilityHint="Muestra la pista de la palabra"
              onPress={() => setOpen(open === s.token ? null : s.token!)}
              style={({ pressed, focused }: { pressed: boolean; focused?: boolean }) => [
                pressed && { opacity: 0.8 },
                focused && { outlineColor: colors.focus, outlineWidth: 3, outlineStyle: "solid", outlineOffset: 2 },
              ]}
            >
              <Text variant="title" eu style={[styles.word, { textDecorationColor: colors.textMuted }]}>{s.text}</Text>
            </Pressable>
          ),
        )}
      </View>
      {/* La región viva existe siempre: un lector de pantalla no anuncia una región que aparece ya llena. */}
      <View aria-live="polite">
        {hint && (
          <View testID="hint" style={[styles.hint, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text variant="body" eu>{hint.text}</Text>
            {hint.tags.map((t) => (
              <Text key={t} variant="label" color="textMuted">{GRAMMAR[t]}</Text>
            ))}
          </View>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  prompt: { gap: space.sm },
  sentence: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline" },
  word: { textDecorationLine: "underline", textDecorationStyle: "dotted" },
  hint: { borderWidth: 2, borderRadius: radius.md, padding: space.md, gap: space.xs },
});
