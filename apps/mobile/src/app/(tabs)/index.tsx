// El camino: secciones A1-B2 con sus unidades y lecciones. Lo hecho, lo abierto y lo bloqueado
// lo calcula @euskera/core a partir del registro de progreso; aquí solo se pinta.
import { coursePath, RULES, unitChest, type LessonStatus } from "@euskera/core";
import { router } from "expo-router";
import { useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { bundled } from "../../course/bundled";
import { lessonLabels, STATUS } from "../../course/labels";
import { usePack } from "../../course/updates";
import { useProgress } from "../../progress/ProgressProvider";
import { UnitChest } from "../../rewards/Chest";
import { DailyGoal } from "../../rewards/DailyGoal";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { Text } from "../../ui/Text";
import { useTheme } from "../../ui/theme";
import { radius, space } from "../../ui/tokens";
import { nombres } from "../../ui/nombres";

export default function Camino() {
  const { lessonsDone, placement, chestsOpened, boostUntil } = useProgress();
  const placedAt = placement?.unit ?? null;
  const pack = usePack();
  const path = useMemo(() => (pack ? coursePath(pack.units, lessonsDone, placedAt) : null), [pack, lessonsDone, placedAt]);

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
        <DailyGoal />
        {boostUntil && (
          <Text testID="boost-active" color="success">
            {`Potenciador activo: ${nombres.xp} ×${RULES.BOOST_MULTIPLIER} hasta las ${new Date(boostUntil).toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" })}`}
          </Text>
        )}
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
                  <View style={styles.guide}>
                    <Button
                      testID={`guide-${unit.id}`}
                      variant="secondary"
                      label="Guía de la unidad"
                      accessibilityLabel={`Guía de la unidad: ${unit.title}`}
                      onPress={() => router.push(`/guia/${unit.id}`)}
                    />
                  </View>
                  <View style={styles.lessons}>
                    {unit.lessons.map((l, i) => (
                      <LessonRow
                        key={l.key}
                        testID={`lesson-${l.key}`}
                        label={labels[i]}
                        status={l.status}
                        onPress={() => router.push(`/leccion/${l.key}`)}
                      />
                    ))}
                  </View>
                  <UnitChest unit={unit.id} title={unit.title} {...unitChest(unit, chestsOpened)} />
                </Card>
              );
            })}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

// Solo la lección abierta se puede empezar; las hechas, las saltadas (prueba de nivel) y las bloqueadas son informativas.
function LessonRow({ label, status, testID, onPress }: { label: string; status: LessonStatus; testID: string; onPress: () => void }) {
  const { colors } = useTheme();
  const open = status === "open";
  return (
    <Pressable
      testID={testID}
      accessible
      accessibilityRole={open ? "button" : undefined}
      accessibilityLabel={`${label}, ${STATUS[status]}`}
      accessibilityHint={open ? "Empieza la lección" : undefined}
      accessibilityState={{ disabled: status === "locked" }}
      disabled={!open}
      onPress={onPress}
      style={({ pressed, focused }: { pressed: boolean; focused?: boolean }) => [
        styles.lesson,
        { borderColor: open ? colors.primary : colors.border, backgroundColor: open ? colors.primary : colors.surface },
        pressed && { opacity: 0.8 },
        focused && { outlineColor: colors.focus, outlineWidth: 3, outlineStyle: "solid", outlineOffset: 2 },
      ]}
    >
      <Text variant="label" style={styles.lessonLabel} color={open ? "onPrimary" : status === "locked" ? "textMuted" : "text"}>
        {label}
      </Text>
      <Text testID={`${testID}-status`} variant="caption" color={open ? "onPrimary" : status === "done" ? "success" : "textMuted"}>
        {STATUS[status]}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, justifyContent: "center", padding: space.xl, gap: space.md },
  screen: { padding: space.xl, gap: space.xl },
  section: { gap: space.md },
  guide: { flexDirection: "row", marginTop: space.sm },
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
