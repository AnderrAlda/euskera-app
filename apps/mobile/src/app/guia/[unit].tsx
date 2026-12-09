// /guia/<unidad>: la guía de la unidad, abierta desde su tarjeta en el camino.
import { router, useLocalSearchParams } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { bundled } from "../../course/bundled";
import { unitGuide, type Pair } from "../../course/guide";
import { usePack } from "../../course/updates";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { Text } from "../../ui/Text";
import { space } from "../../ui/tokens";

export function generateStaticParams() {
  return bundled.ok ? bundled.pack.units.map((u) => ({ unit: u.id })) : [];
}

const back = () => (router.canGoBack() ? router.back() : router.replace("/"));

export default function Guia() {
  const { unit } = useLocalSearchParams<{ unit: string }>();
  const pack = usePack();
  const guide = pack ? unitGuide(pack, unit) : null;

  if (!guide) {
    return (
      <SafeAreaView style={styles.center}>
        <Text testID="guide-missing" variant="heading" accessibilityRole="alert">Esta unidad no tiene guía.</Text>
        <Button testID="back" variant="secondary" label="Volver" onPress={back} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.flex} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.screen}>
        <View style={styles.top}>
          <Button testID="back" variant="secondary" label="Volver" onPress={back} />
        </View>
        <View>
          <Text variant="label" color="textMuted">{guide.situation}</Text>
          <Text testID="guide-title" variant="title" accessibilityRole="header">{`Guía: ${guide.title}`}</Text>
        </View>

        <Section title="Gramática" testID="guide-grammar">
          <Text>{guide.body}</Text>
          {guide.grammar.map((g) => <Text key={g} variant="label">{`· ${g}`}</Text>)}
        </Section>

        {guide.keySentences.length > 0 && (
          <Section title="Frases clave" testID="guide-sentences">
            {guide.keySentences.map((p) => <PairRow key={p.eu} pair={p} />)}
          </Section>
        )}

        {guide.vocabulary.length > 0 && (
          <Section title="Vocabulario" testID="guide-vocabulary">
            {guide.vocabulary.map((p, i) => <PairRow key={`${i}-${p.eu}`} pair={p} />)}
          </Section>
        )}

        {guide.notes.length > 0 && (
          <Section title="Notas culturales" testID="guide-notes">
            {guide.notes.map((n) => (
              <Card key={n.id}>
                <Text variant="label">{n.title}</Text>
                <Text>{n.body}</Text>
              </Card>
            ))}
          </Section>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ title, testID, children }: { title: string; testID: string; children: React.ReactNode }) {
  return (
    <View testID={testID} style={styles.section}>
      <Text variant="heading" accessibilityRole="header">{title}</Text>
      {children}
    </View>
  );
}

// La palabra en euskera con su voz para el lector de pantalla; la traducción, en castellano.
function PairRow({ pair }: { pair: Pair }) {
  return (
    <View style={styles.pair} accessible>
      <Text eu variant="label">{pair.eu}</Text>
      <Text color="textMuted">{pair.es}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, justifyContent: "center", padding: space.xl, gap: space.lg },
  screen: { padding: space.xl, gap: space.xl },
  top: { flexDirection: "row" },
  section: { gap: space.sm },
  pair: { gap: space.xs },
});
