// Pantalla de prueba de la verificación: elegir una opción y comprobarla con @euskera/core.
// La recorren e2e/smoke.yaml (simulador de iOS, por el enlace euskera://proba) y e2e/web/smoke.spec.ts (Expo web, en /proba).
import { grade, type Verdict } from "@euskera/core";
import { Sentence } from "@euskera/schema";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useProgress } from "../progress/ProgressProvider";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";
import { nombres } from "../ui/nombres";

const OPTIONS = ["Agur", "Kaixo", "Eskerrik asko"] as const;

const KAIXO = Sentence.parse({
  id: "s_kaixo",
  eu: "Kaixo",
  tokens: [{ t: "Kaixo", lemma: "kaixo", gloss: "hola" }],
  es: ["hola"],
});

export default function Proba() {
  const [choice, setChoice] = useState<string | null>(null);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const { xp, streak, record } = useProgress();

  async function check(answer: string) {
    const v = grade(KAIXO, "eu", answer);
    if (v.kind === "correct") await record({ type: "lesson_done", lesson: "proba", xp: 10, perfect: false, combo: 1 });
    setVerdict(v);
  }

  return (
    <View style={styles.screen}>
      <Text testID="progress" variant="caption" color="textMuted">
        {`${nombres.xp}: ${xp} · ${nombres.racha}: ${streak} ${streak === 1 ? "día" : "días"}`}
      </Text>
      <Text variant="title" eu accessibilityRole="header">
        Nola esaten da «hola» euskaraz?
      </Text>
      {OPTIONS.map((o) => (
        <Card
          key={o}
          testID={`option-${o}`}
          selected={choice === o}
          eu
          onPress={() => { setChoice(o); setVerdict(null); }}
        >
          <Text eu>{o}</Text>
        </Card>
      ))}
      <Button
        testID="check"
        label="Egiaztatu"
        eu
        disabled={choice === null}
        onPress={() => choice && check(choice)}
      />
      {verdict && (
        <Text
          testID="verdict"
          eu
          variant="heading"
          color={verdict.kind === "correct" ? "success" : "danger"}
          accessibilityLiveRegion="polite"
        >
          {verdict.kind === "correct" ? "Zuzena!" : `Ez. Erantzun zuzena: ${verdict.kind === "wrong" ? verdict.best : verdict.expected}`}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: "center", padding: space.xl, gap: space.md },
});
