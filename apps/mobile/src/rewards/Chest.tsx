// Cofres y bonus (roadmap P36): el desglose de lo que da una lección, el cofre de la lección perfecta
// y el del final de cada unidad. Los premios salen de @euskera/core; aquí solo se pintan.
import { lessonReward, openChest, type ChestStatus } from "@euskera/core";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useProgress } from "../progress/ProgressProvider";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";
import { cuenta, nombres } from "../ui/nombres";

export const coinsText = cuenta.moneda;

type Reward = ReturnType<typeof lessonReward>;

/** La base, los bonus y el potenciador que forman el XP de la lección, y las monedas. */
export function RewardBreakdown({ reward, combo }: { reward: Reward; combo: number }) {
  return (
    <View testID="reward" style={styles.rows}>
      <Row testID="reward-base" label="Lección terminada" value={`+${cuenta.xp(reward.base)}`} />
      {reward.perfect > 0 && <Row testID="reward-perfect" label="Bonus de lección perfecta" value={`+${cuenta.xp(reward.perfect)}`} />}
      {reward.combo > 0 && <Row testID="reward-combo" label={`Bonus de combo (${combo} seguidas)`} value={`+${cuenta.xp(reward.combo)}`} />}
      {reward.multiplier > 1 && <Row testID="reward-boost" label="Potenciador activo" value={`×${reward.multiplier}`} />}
      <Row testID="reward-coins" label={nombres.moneda} value={`+${reward.coins}`} />
    </View>
  );
}

function Row({ label, value, testID }: { label: string; value: string; testID: string }) {
  return (
    <View testID={testID} style={styles.row}>
      <Text color="textMuted">{label}</Text>
      <Text variant="label">{value}</Text>
    </View>
  );
}

/** El cofre de una lección perfecta: sus monedas ya están en el saldo; abrirlo solo las enseña. */
export function LessonChest({ coins }: { coins: number }) {
  const [open, setOpen] = useState(false);
  return (
    <Card testID="lesson-chest">
      <View style={styles.rows}>
        <Text variant="label" accessibilityRole="header">{`${nombres.cofre} de lección perfecta`}</Text>
        {!open && <Button testID="open-lesson-chest" label={`Abrir ${nombres.cofre}`} onPress={() => setOpen(true)} />}
        {/* Región viva siempre montada: el lector anuncia el premio al abrir. */}
        <View accessibilityLiveRegion="polite" aria-live="polite">
          {open && <Text testID="lesson-chest-coins" variant="heading" color="success">{`+${coinsText(coins)}`}</Text>}
        </View>
      </View>
    </Card>
  );
}

/** El cofre del final de una unidad: se abre al terminarla y el premio queda en el registro. */
export function UnitChest({ unit, title, status, coins }: { unit: string; title: string; status: ChestStatus; coins: number | null }) {
  const progress = useProgress();
  // Cerrojo síncrono contra dobles toques; aunque llegaran dos eventos, solo cuenta el primero.
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  async function open() {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      await progress.record(openChest(unit, `${unit}:${Date.now()}:${Math.random()}`));
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }
  return (
    <View testID={`chest-${unit}`} style={styles.unit}>
      {status === "ready" && (
        <Button
          testID={`open-chest-${unit}`}
          label={`Abrir ${nombres.cofre}`}
          accessibilityLabel={`Abrir ${nombres.cofre} de la unidad: ${title}`}
          disabled={saving}
          onPress={open}
        />
      )}
      {/* Región viva siempre montada: el lector anuncia el premio al abrir. */}
      <View accessibilityLiveRegion="polite" aria-live="polite">
        {status !== "ready" && (
          <Text testID={`chest-${unit}-status`} color={status === "opened" ? "success" : "textMuted"}>
            {status === "opened" ? `${nombres.cofre} abierta: +${coinsText(coins!)}` : `${nombres.cofre}: termina la unidad para abrirla`}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rows: { gap: space.sm },
  row: { flexDirection: "row", justifyContent: "space-between", gap: space.md },
  unit: { marginTop: space.md },
});
