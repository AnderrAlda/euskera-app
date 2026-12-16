// La meta del día en el camino (P34): la racha, la barra de XP de hoy y, si toca, la celebración de un hito o
// la racha que aún se puede recuperar. Los textos animan, no culpan.
import { onboardingGoal } from "@euskera/core";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { loadAnswers } from "../onboarding/answers";
import { useProgress } from "../progress/ProgressProvider";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { ProgressBar } from "../ui/ProgressBar";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";
import { cuenta, hitos, nombres } from "../ui/nombres";

export const dias = (n: number) => `${n} ${n === 1 ? "día" : "días"}`;

export function DailyGoal() {
  const { streak, goal, todayXp, milestone, repairable, log, record } = useProgress();
  useGoalFromOnboarding(log, record);
  const done = todayXp >= goal;
  const hito = milestone ? hitos[milestone] : null;
  return (
    <Card testID="daily-goal">
      <Text testID="goal-streak" variant="heading">{`${nombres.racha}: ${dias(streak)}`}</Text>
      <Text testID="goal-text">{`Meta del día: ${todayXp} / ${cuenta.xp(goal)}`}</Text>
      <ProgressBar value={todayXp / goal} accessibilityLabel={`Meta del día: ${todayXp} de ${cuenta.xp(goal)}`} />
      <Text testID="goal-status" color={done ? "success" : "textMuted"}>
        {done ? "Meta cumplida hoy. Mañana, otro paso." : `Te faltan ${cuenta.xp(goal - todayXp)} para la meta de hoy.`}
      </Text>
      {hito && (
        <View testID="streak-milestone" style={styles.hito} accessibilityLiveRegion="polite">
          <Text variant="heading" eu>{hito.eu}</Text>
          <Text>{`${dias(milestone!)} de ${nombres.racha}. ${hito.es}`}</Text>
          <Button testID="share-milestone" variant="secondary" label="Compartir el hito" onPress={() => router.push("/compartir?k=hito")} />
        </View>
      )}
      {streak === 0 && repairable > 0 && (
        <Text testID="goal-repairable">{`Tu ${nombres.racha} de ${dias(repairable)} aún se puede recuperar.`}</Text>
      )}
      <Button testID="open-streak" variant="secondary" label={`Ver tu ${nombres.racha}`} onPress={() => router.push("/racha")} />
    </Card>
  );
}

/** La meta sale de los minutos del onboarding: se registra una vez (ver `onboardingGoal`). */
function useGoalFromOnboarding(log: ReturnType<typeof useProgress>["log"], record: ReturnType<typeof useProgress>["record"]) {
  const [minutes] = useState(() => loadAnswers()?.minutes ?? null);
  const xp = onboardingGoal(minutes, log);
  useEffect(() => {
    if (xp !== null) void record({ type: "goal", xp });
  }, [xp, record]);
}

const styles = StyleSheet.create({
  hito: { gap: space.xs, marginTop: space.sm },
});
