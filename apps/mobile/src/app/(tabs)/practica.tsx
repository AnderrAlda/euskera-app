// La pestaña de práctica (P27): cada modo enseña cuántas preguntas tiene hoy su sesión y la abre.
import { router } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { usePack } from "../../course/updates";
import { MODES, PRACTICE, practiceFor } from "../../practice/session";
import { useProgress } from "../../progress/ProgressProvider";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { Text } from "../../ui/Text";
import { space } from "../../ui/tokens";

export default function Practica() {
  const { srs } = useProgress();
  const pack = usePack();
  return (
    <SafeAreaView style={styles.flex} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.screen}>
        <Text variant="title" accessibilityRole="header">Práctica</Text>
        {MODES.map((mode) => {
          const size = pack ? practiceFor(pack, srs, mode).length : 0;
          const { title, detail, empty } = PRACTICE[mode];
          return (
            <Card key={mode} testID={`practice-${mode}`}>
              <View style={styles.card}>
                <Text variant="heading" accessibilityRole="header">{title}</Text>
                <Text color="textMuted">{detail}</Text>
                {size > 0 ? (
                  <Button
                    testID={`start-${mode}`}
                    label={`Empezar · ${size} ${size === 1 ? "pregunta" : "preguntas"}`}
                    accessibilityLabel={`Empezar ${title.toLowerCase()}, ${size} ${size === 1 ? "pregunta" : "preguntas"}`}
                    onPress={() => router.push(`/practica/${mode}`)}
                  />
                ) : (
                  <Text testID={`empty-${mode}`}>{empty}</Text>
                )}
              </View>
            </Card>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { padding: space.xl, gap: space.lg },
  card: { gap: space.sm },
});
