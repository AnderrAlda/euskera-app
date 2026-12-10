// Perfil local (roadmap P38): racha, XP, puntuación de nivel con su equivalencia orientativa en MCER y logros.
// Todo sale del registro vía @euskera/core; aquí solo se pinta.
import { coursePath, levelScore, type Achievement } from "@euskera/core";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { usePack } from "../course/updates";
import { useProgress } from "../progress/ProgressProvider";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";
import { Bar } from "./Quests";

export function Profile() {
  const { streak, xp, achievements, lessonsDone, placement } = useProgress();
  const pack = usePack();
  const level = useMemo(
    () => pack && levelScore(coursePath(pack.units, lessonsDone, placement?.unit ?? null), placement?.cefr ?? null),
    [pack, lessonsDone, placement],
  );
  return (
    <View testID="profile" style={styles.list}>
      <Card>
        <View style={styles.item}>
          <Text testID="profile-streak">{`Racha: ${streak} ${streak === 1 ? "día" : "días"}`}</Text>
          <Text testID="profile-xp">{`XP: ${xp}`}</Text>
          {level && (
            <>
              <Text testID="level-cefr" variant="heading">{`Nivel orientativo ${level.cefr}`}</Text>
              <Text testID="level-score">{`Puntuación de nivel: ${level.score}`}</Text>
              <Text color="textMuted">Es una equivalencia orientativa con el MCER, no un certificado.</Text>
            </>
          )}
        </View>
      </Card>
      <Text variant="heading" accessibilityRole="header">Logros</Text>
      {achievements.map((a) => (
        <AchievementCard key={a.id} a={a} />
      ))}
    </View>
  );
}

function AchievementCard({ a }: { a: Achievement }) {
  const last = a.earned.at(-1);
  return (
    <Card testID={`achievement-${a.id}`}>
      <View style={styles.item}>
        <Text variant="label">{a.what}</Text>
        {last ? (
          <Text testID={`achievement-${a.id}-earned`} color="success">
            {"Insignias: "}
            <Text eu color="success">{a.earned.map((t) => t.name).join(", ")}</Text>
          </Text>
        ) : (
          <Text color="textMuted">Aún sin insignia</Text>
        )}
        {a.next ? (
          <>
            <Bar value={a.value} max={a.next.at} label={`${a.what}: hacia la siguiente insignia`} />
            <Text testID={`achievement-${a.id}-progress`} color="textMuted">{`${a.value} / ${a.next.at} para la siguiente`}</Text>
          </>
        ) : (
          <Text testID={`achievement-${a.id}-progress`} color="textMuted">{`${a.value}: todas las insignias ganadas`}</Text>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.md },
  item: { gap: space.sm },
});
