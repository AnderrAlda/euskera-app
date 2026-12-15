// La meta del día en el camino (P34): la racha, la barra de XP de hoy y, si toca, la celebración de un hito o
// la racha que aún se puede recuperar. Los textos animan, no culpan.
import { goalXp, RULES } from "@euskera/core";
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
      <View style={styles.row}>
        <Text testID="goal-streak" variant="heading">{`${nombres.racha}: ${dias(streak)}`}</Text>
      </View>
      <Text testID="goal-text">{`Meta del día: ${todayXp} / ${cuenta.xp(goal)}`}</Text>
      <ProgressBar value={todayXp / goal} accessibilityLabel={`Meta del día: ${todayXp} de ${cuenta.xp(goal)}`} />
      <Text testID="goal-status" color={done ? "success" : "textMuted"}>
        {done ? "Meta cumplida hoy. Mañana, otro paso." : `Te faltan ${cuenta.xp(goal - todayXp)} para la meta de hoy.`}
      </Text>
      {hito && (
        <View testID="streak-milestone" style={styles.hito} accessibilityLiveRegion="polite">
          <Text variant="heading" eu>{hito.eu}</Text>
          <Text>{`${dias(milestone!)} de ${nombres.racha}. ${hito.es}`}</Text>
        </View>
      )}
      {streak === 0 && repairable > 0 && (
        <Text testID="goal-repairable">{`Tu ${nombres.racha} de ${dias(repairable)} aún se puede recuperar.`}</Text>
      )}
      <Button testID="open-streak" variant="secondary" label={`Ver tu ${nombres.racha}`} onPress={() => router.push("/racha")} />
    </Card>
  );
}

/**
 * La meta sale de los minutos del onboarding. Se registra una vez, si el registro aún no tiene ninguna (cuenta
 * nueva o anterior a P34); luego solo la cambian los ajustes. Con 5 minutos no hace falta: es la meta por defecto.
 */
function useGoalFromOnboarding(log: ReturnType<typeof useProgress>["log"], record: ReturnType<typeof useProgress>["record"]) {
  const [answers] = useState(loadAnswers);
  const xp = answers && goalXp(answers.minutes);
  const missing = xp !== null && xp !== RULES.DEFAULT_GOAL_XP && !log.some((e) => e.type === "goal");
  useEffect(() => {
    if (missing) void record({ type: "goal", xp: xp! });
  }, [missing, xp, record]);
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  hito: { gap: space.xs, marginTop: space.sm },
});
