// Pantalla de prueba de la verificación: elegir una opción y comprobarla con @euskera/core.
// La recorren e2e/smoke.yaml (simulador de iOS) y e2e/web/smoke.spec.ts (Expo web).
import { grade, type Verdict } from "@euskera/core";
import { Sentence } from "@euskera/schema";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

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

  return (
    <View style={styles.screen}>
      <Text style={styles.prompt} accessibilityRole="header">
        Nola esaten da «hola» euskaraz?
      </Text>
      {OPTIONS.map((o) => (
        <Pressable
          key={o}
          testID={`option-${o}`}
          accessibilityRole="button"
          accessibilityState={{ selected: choice === o }}
          onPress={() => { setChoice(o); setVerdict(null); }}
          style={[styles.option, choice === o && styles.selected]}
        >
          <Text style={styles.optionText} accessibilityLanguage="eu">{o}</Text>
        </Pressable>
      ))}
      <Pressable
        testID="check"
        accessibilityRole="button"
        accessibilityState={{ disabled: choice === null }}
        disabled={choice === null}
        onPress={() => choice && setVerdict(grade(KAIXO, "eu", choice))}
        style={[styles.check, choice === null && styles.disabled]}
      >
        <Text style={styles.checkText}>Egiaztatu</Text>
      </Pressable>
      {verdict && (
        <Text testID="verdict" accessibilityLiveRegion="polite" style={styles.verdict}>
          {verdict.kind === "correct" ? "Zuzena!" : `Ez. Erantzun zuzena: ${verdict.kind === "wrong" ? verdict.best : verdict.expected}`}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: "center", padding: 24, gap: 12, backgroundColor: "#fff" },
  prompt: { fontSize: 22, fontWeight: "600", marginBottom: 12, color: "#111" },
  option: { borderWidth: 2, borderColor: "#ccc", borderRadius: 12, padding: 16 },
  selected: { borderColor: "#1a7f37", backgroundColor: "#e8f5ec" },
  optionText: { fontSize: 18, color: "#111" },
  check: { marginTop: 12, backgroundColor: "#1a7f37", borderRadius: 12, padding: 16, alignItems: "center" },
  disabled: { opacity: 0.4 },
  checkText: { color: "#fff", fontSize: 18, fontWeight: "600" },
  verdict: { marginTop: 12, fontSize: 20, fontWeight: "600", color: "#111" },
});
