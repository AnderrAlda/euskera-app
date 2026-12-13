// Misiones diarias y reto mensual (roadmap P37): progreso derivado del registro y un reclamo por premio.
import { claimQuest, type Quest } from "@euskera/core";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useProgress } from "../progress/ProgressProvider";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { useTheme } from "../ui/theme";
import { radius, space } from "../ui/tokens";
import { cuenta } from "../ui/nombres";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function questTitle({ kind, target }: Pick<Quest, "kind" | "target">) {
  switch (kind) {
    case "lessons":
      return `Termina ${plural(target, "lección", "lecciones")}`;
    case "correct":
      return `Acierta ${plural(target, "respuesta", "respuestas")}`;
    case "perfect":
      return target === 1 ? "Termina una lección sin fallos" : `Termina ${target} lecciones sin fallos`;
    case "combo":
      return `Encadena ${target} aciertos seguidos`;
  }
}

const coinsText = cuenta.moneda;

export function Bar({ value, max, label }: { value: number; max: number; label: string }) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max, now: value }}
      style={[styles.bar, { backgroundColor: colors.border }]}
    >
      <View style={[styles.fill, { width: `${(100 * value) / max}%`, backgroundColor: colors.primary }]} />
    </View>
  );
}

export function Quests() {
  const progress = useProgress();
  const [claimedNow, setClaimedNow] = useState<Quest | null>(null);
  // Cerrojo síncrono: un doble toque no debe registrar dos reclamos.
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);

  async function claim(quest: Quest) {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      await progress.record(claimQuest(progress.questDay, quest));
      setClaimedNow(quest);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  const { month, badges } = progress;
  return (
    <View testID="quests" style={styles.list}>
      <Text variant="heading" accessibilityRole="header">Misiones de hoy</Text>
      {progress.quests.map((q) => {
        const title = questTitle(q);
        return (
          <Card key={q.id} testID={`quest-${q.id}`}>
            <View style={styles.item}>
              <Text variant="label">{title}</Text>
              <Bar value={q.progress} max={q.target} label={title} />
              <Text testID={`quest-progress-${q.id}`} color="textMuted">{`${q.progress} / ${q.target} · ${coinsText(q.coins)}`}</Text>
              {q.claimed ? (
                <Text testID={`quest-claimed-${q.id}`} color="success">Premio reclamado</Text>
              ) : (
                <Button
                  testID={`claim-${q.id}`}
                  label={`Reclamar ${coinsText(q.coins)}`}
                  accessibilityLabel={`${title}: reclamar ${coinsText(q.coins)}.${q.done ? "" : " Aún no está hecha."}`}
                  disabled={!q.done || saving}
                  onPress={() => claim(q)}
                />
              )}
            </View>
          </Card>
        );
      })}
      {/* Región viva siempre montada: el lector anuncia el premio cuando entra. */}
      <View accessibilityLiveRegion="polite" aria-live="polite">
        {claimedNow && (
          <Text testID="claimed" color="success">{`+${coinsText(claimedNow.coins)}. Ahora tienes ${coinsText(progress.coins)}.`}</Text>
        )}
      </View>

      <Text variant="heading" accessibilityRole="header">Reto del mes</Text>
      <Card testID="monthly">
        <View style={styles.item}>
          <Text variant="label">{`Insignia ${month.badge.name}`}</Text>
          <Text>{month.badge.what}</Text>
          <Bar value={Math.min(month.done, month.target)} max={month.target} label={`Reto del mes: misiones hechas`} />
          <Text testID="monthly-progress" color="textMuted">
            {month.done >= month.target ? "¡Insignia ganada!" : `${month.done} / ${month.target} misiones hechas este mes`}
          </Text>
        </View>
      </Card>
      {badges.length > 0 && (
        <View testID="badges" style={styles.item}>
          <Text variant="label" accessibilityRole="header">Tus insignias</Text>
          {badges.map((b) => (
            <Text key={b.month}>{`${b.name} (${b.month})`}</Text>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.md },
  item: { gap: space.sm },
  bar: { height: 8, borderRadius: radius.sm, overflow: "hidden" },
  fill: { height: "100%" },
});
