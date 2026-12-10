// La pestaña de práctica (P27, P28): cada sesión enseña cuántas preguntas tiene hoy y la abre. La de errores enseña
// además los fallos agrupados por gramática; los módulos de gramática van en su propia sección.
import { mistakesByTag } from "@euskera/core";
import { router } from "expo-router";
import { useMemo } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { GRAMMAR } from "../../course/guide";
import { usePack } from "../../course/updates";
import { MODES, MODULES, PRACTICE, practiceFor, type PracticeKey } from "../../practice/session";
import { useProgress } from "../../progress/ProgressProvider";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { Text } from "../../ui/Text";
import { space } from "../../ui/tokens";

const fallos = (n: number) => `${n} ${n === 1 ? "fallo" : "fallos"}`;

export default function Practica() {
  const { srs, events } = useProgress();
  const pack = usePack();
  const sizes = useMemo(
    () => new Map([...MODES, ...MODULES].map((key) => [key, pack ? practiceFor(pack, { srs, events }, key).length : 0])),
    [pack, srs, events],
  );
  const mistakes = useMemo(() => mistakesByTag(events), [events]);

  const card = (key: PracticeKey) => {
    const size = sizes.get(key) ?? 0;
    const { title, detail, empty } = PRACTICE[key];
    return (
      <Card key={key} testID={`practice-${key}`}>
        <View style={styles.card}>
          <Text variant="heading" accessibilityRole="header">{title}</Text>
          <Text color="textMuted">{detail}</Text>
          {key === "errors" && mistakes.length > 0 && (
            <View testID="mistake-groups" style={styles.groups}>
              {mistakes.map(({ tag, count }) => (
                <Text key={tag} testID={`mistakes-${tag}`}>{`${GRAMMAR[tag]} · ${fallos(count)}`}</Text>
              ))}
            </View>
          )}
          {size > 0 ? (
            <Button
              testID={`start-${key}`}
              label={`Empezar · ${size} ${size === 1 ? "pregunta" : "preguntas"}`}
              accessibilityLabel={`Empezar ${title} · ${size} ${size === 1 ? "pregunta" : "preguntas"}`}
              onPress={() => router.push(`/practica/${key}`)}
            />
          ) : (
            <Text testID={`empty-${key}`}>{empty}</Text>
          )}
        </View>
      </Card>
    );
  };

  return (
    <SafeAreaView style={styles.flex} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.screen}>
        <Text variant="title" accessibilityRole="header">Práctica</Text>
        {MODES.map(card)}
        <Text variant="title" accessibilityRole="header">Gramática</Text>
        {MODULES.map(card)}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { padding: space.xl, gap: space.lg },
  card: { gap: space.sm },
  groups: { gap: space.xs },
});
