// El camino: secciones A1-B2 con sus unidades y lecciones. Lo hecho, lo abierto y lo bloqueado
// lo calcula @euskera/core a partir del registro de progreso; aquí solo se pinta.
import { coursePath, type LessonStatus } from "@euskera/core";
import { useMemo } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { bundled } from "../../course/bundled";
import { lessonLabels, STATUS } from "../../course/labels";
import { useProgress } from "../../progress/ProgressProvider";
import { Card } from "../../ui/Card";
import { Text } from "../../ui/Text";
import { useTheme } from "../../ui/theme";
import { radius, space } from "../../ui/tokens";

export default function Camino() {
  const { lessonsDone } = useProgress();
  const path = useMemo(() => (bundled.ok ? coursePath(bundled.pack.units, lessonsDone) : null), [lessonsDone]);

  if (!path) {
    return (
      <SafeAreaView style={styles.center}>
        <Text testID="pack-error" variant="heading" color="danger" accessibilityRole="alert">
          No se ha podido cargar el curso.
        </Text>
        {!bundled.ok && <Text color="textMuted">{bundled.error}</Text>}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.flex} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.screen}>
        <Text variant="title" accessibilityRole="header">Camino</Text>
        {path.map((section) => (
          <View key={section.cefr} testID={`section-${section.cefr}`} style={styles.section}>
            <Text variant="heading" accessibilityRole="header">{`Nivel ${section.cefr}`}</Text>
            {section.units.length === 0 && <Text color="textMuted">Sus unidades llegan más adelante.</Text>}
            {section.units.map((unit) => {
              const labels = lessonLabels(unit.lessons);
              return (
                <Card key={unit.id} testID={`unit-${unit.id}`}>
                  <Text variant="label" color="textMuted">{unit.situation}</Text>
                  <Text variant="heading" accessibilityRole="header">{unit.title}</Text>
                  <View style={styles.lessons}>
                    {unit.lessons.map((l, i) => (
                      <LessonRow key={l.key} testID={`lesson-${l.key}`} label={labels[i]} status={l.status} />
                    ))}
                  </View>
                </Card>
              );
            })}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function LessonRow({ label, status, testID }: { label: string; status: LessonStatus; testID: string }) {
  const { colors } = useTheme();
  const open = status === "open";
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={`${label}, ${STATUS[status]}`}
      accessibilityState={{ disabled: status === "locked" }}
      style={[
        styles.lesson,
        { borderColor: open ? colors.primary : colors.border, backgroundColor: open ? colors.primary : colors.surface },
      ]}
    >
      <Text variant="label" style={styles.lessonLabel} color={open ? "onPrimary" : status === "locked" ? "textMuted" : "text"}>
        {label}
      </Text>
      <Text testID={`${testID}-status`} variant="caption" color={open ? "onPrimary" : status === "done" ? "success" : "textMuted"}>
        {STATUS[status]}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, justifyContent: "center", padding: space.xl, gap: space.md },
  screen: { padding: space.xl, gap: space.xl },
  section: { gap: space.md },
  lessons: { gap: space.sm, marginTop: space.md },
  lessonLabel: { flexShrink: 1 },
  lesson: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: space.md,
    borderWidth: 2,
    borderRadius: radius.md,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
  },
});
