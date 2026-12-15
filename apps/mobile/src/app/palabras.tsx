// /palabras (P29): cada palabra aprendida con su audio de contexto, sus formas más usadas y su fuerza de memoria,
// de la más débil a la más fuerte.
import { router } from "expo-router";
import { useEffect, useMemo } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { stopAudio, useSentenceAudio } from "../audio/player";
import { usePack } from "../course/updates";
import type { Pack } from "@euskera/schema";
import { learnedWords, type LearnedWord } from "../practice/words";
import { useProgress } from "../progress/ProgressProvider";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { ProgressBar } from "../ui/ProgressBar";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";

export default function Palabras() {
  const pack = usePack();
  return pack ? <WordList pack={pack} /> : null;
}

function WordList({ pack }: { pack: Pack }) {
  const { srs } = useProgress();
  const audio = useSentenceAudio(pack);
  const list = useMemo(() => learnedWords(pack, srs, audio.has), [pack, srs, audio]);
  useEffect(() => stopAudio, []);

  const row = ({ item: w }: { item: LearnedWord }) => {
    const strength = Math.round(w.strength * 100);
    return (
      <Card testID={`word-${w.lemma}`}>
        <View style={styles.row}>
          <View style={styles.text}>
            <Text variant="heading" eu>{w.lemma}</Text>
            <Text color="textMuted">{w.gloss}</Text>
            {w.forms.length > 0 && <Text testID={`forms-${w.lemma}`} eu>{w.forms.join(" · ")}</Text>}
            <ProgressBar value={w.strength} accessibilityLabel={`Fuerza de ${w.lemma}: ${strength} %`} />
          </View>
          {w.example && (
            <Button
              testID={`listen-${w.lemma}`}
              variant="secondary"
              label="Escuchar"
              accessibilityLabel={`Escuchar ${w.lemma} en una frase`}
              onPress={() => audio.play(w.example!)}
            />
          )}
        </View>
      </Card>
    );
  };

  return (
    <SafeAreaView style={styles.flex} edges={["top"]}>
      <FlatList
        testID="word-list"
        data={list}
        keyExtractor={(w) => w.id}
        renderItem={row}
        contentContainerStyle={styles.screen}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text variant="title" accessibilityRole="header">Tus palabras</Text>
            <Text color="textMuted">De la que más se te olvida a la que mejor recuerdas.</Text>
          </View>
        }
        ListEmptyComponent={<Text testID="words-empty">Haz una lección y aquí verás las palabras que aprendes.</Text>}
        ListFooterComponent={
          <Button testID="words-back" variant="secondary" label="Volver" onPress={() => (router.canGoBack() ? router.back() : router.replace("/practica"))} />
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { padding: space.xl, gap: space.lg },
  header: { gap: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  text: { flex: 1, gap: space.xs },
});
