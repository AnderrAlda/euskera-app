// Prueba de nivel (roadmap P22). Se ofrece al terminar el onboarding a quien dijo que ya sabe algo. Las preguntas
// suben o bajan de nivel según las respuestas (@euskera/core, placement.ts) y el resultado, un nivel MCER, coloca
// al usuario en una unidad del camino con el evento `placement`. Quien no quiere hacerla empieza desde el principio.
import { placementAnswer, placementStart, placementUnit, type PlacementState } from "@euskera/core";
import type { Cefr } from "@euskera/schema";
import { useState, type ReactNode } from "react";
import { AccessibilityInfo, Platform, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { usePack } from "../course/updates";
import { useProgress } from "../progress/ProgressProvider";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";
import { loadAnswers } from "./answers";
import { useStartFirstLesson } from "./firstLesson";
import { PLACEMENT_ITEMS } from "./placementItems";

const RESULT: Record<Cefr, string> = {
  A1: "Empiezas por lo básico, pero irás deprisa por lo que ya conoces.",
  A2: "Te defiendes en situaciones sencillas: el camino empieza en las frases del día a día.",
  B1: "Entiendes y te expresas en lo cotidiano: toca soltarse con lo que se dice de verdad.",
  B2: "Tienes un buen nivel: vas a lo más fino del idioma.",
};

export function PlacementScreen() {
  const { record } = useProgress();
  const pack = usePack();
  const startFirstLesson = useStartFirstLesson();
  const [state, setState] = useState<PlacementState | null>(null);
  const [choice, setChoice] = useState<number>();
  const [asked, setAsked] = useState(0);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const show = (next: PlacementState) => {
    setState(next);
    setChoice(undefined);
    if (Platform.OS === "ios")
      AccessibilityInfo.announceForAccessibility(next.kind === "done" ? `Tu nivel: ${next.cefr}` : `Pregunta ${asked + 2}`);
  };
  const answer = (correct: boolean) => {
    if (state?.kind !== "asking") return;
    setAsked(asked + 1);
    show(placementAnswer(state, correct));
  };
  const finish = async (cefr: Cefr) => {
    const unit = pack && placementUnit(pack.units, cefr);
    setSaving(true);
    setFailed(false);
    try {
      if (unit) await record({ type: "placement", cefr, unit });
      startFirstLesson(unit || null);
    } catch {
      // Sin guardar, el camino empezaría desde el principio: se queda aquí para reintentar.
      setFailed(true);
      setSaving(false);
    }
  };

  if (!state) {
    return (
      <Screen testID="placement-intro" title="¿Hacemos una prueba de nivel?">
        <Text color="textMuted">
          Unas pocas preguntas para que empieces donde te toca, sin repetir lo que ya sabes. Suben o bajan de nivel según
          aciertes, y si no sabes una, no pasa nada.
        </Text>
        <Actions>
          <Button testID="start" label="Hacer la prueba" onPress={() => show(placementStart(loadAnswers()?.level ?? "algo"))} />
          <Button testID="skip" label="Empezar desde el principio" variant="secondary" onPress={() => startFirstLesson()} />
        </Actions>
      </Screen>
    );
  }

  if (state.kind === "done") {
    const unit = pack && placementUnit(pack.units, state.cefr);
    const placed = pack?.units.find((u) => u.id === unit);
    return (
      <Screen testID="placement-result" title={`Tu nivel: ${state.cefr}`}>
        <Text>{RESULT[state.cefr]}</Text>
        {placed && placed.cefr !== state.cefr && (
          <Text testID="placement-later" color="textMuted">
            {`Las unidades de ${state.cefr} llegan más adelante; mientras, empiezas en «${placed.title}».`}
          </Text>
        )}
        <Text variant="caption" color="textMuted">
          Es orientativo: el nivel MCER de A1 a B2, la escala de los perfiles lingüísticos.
        </Text>
        {failed && (
          <Text testID="placement-error" color="danger" accessibilityRole="alert">
            No se ha podido guardar el resultado. Vuelve a intentarlo.
          </Text>
        )}
        <Actions>
          <Button testID="go" label="Empezar a aprender" disabled={saving} onPress={() => void finish(state.cefr)} />
        </Actions>
      </Screen>
    );
  }

  const item = PLACEMENT_ITEMS[state.level][state.index];
  return (
    <Screen testID="placement-question" title={`Pregunta ${asked + 1}`}>
      <Text testID="placement-ask" variant="heading">{item.ask}</Text>
      {item.eu && <Text testID="placement-eu" variant="heading" eu>{item.eu}</Text>}
      <View role="radiogroup" aria-label={item.ask} style={styles.options}>
        {item.options.map((o, i) => (
          <Card key={`${state.level}-${state.index}-${i}`} testID={`option-${i}`} eu={item.optionsIn === "eu"} selected={choice === i} onPress={() => setChoice(i)}>
            <Text variant="label" eu={item.optionsIn === "eu"}>{o}</Text>
          </Card>
        ))}
      </View>
      <Actions>
        <Button testID="next" label="Continuar" disabled={choice === undefined} onPress={() => answer(choice === item.answer)} />
        <Button testID="dont-know" label="No lo sé" variant="secondary" onPress={() => answer(false)} />
      </Actions>
    </Screen>
  );
}

function Screen({ testID, title, children }: { testID: string; title: string; children: ReactNode }) {
  return (
    <SafeAreaView style={styles.flex}>
      <ScrollView contentContainerStyle={styles.screen}>
        <View testID={testID} style={styles.body}>
          {/* Los pasos no son rutas: el cambio se anuncia con la región viva del título (web y Android). */}
          <View aria-live="polite" accessibilityLiveRegion="polite">
            <Text variant="title" accessibilityRole="header">{title}</Text>
          </View>
          {children}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const Actions = ({ children }: { children: ReactNode }) => <View style={styles.actions}>{children}</View>;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flexGrow: 1, padding: space.xl },
  body: { flex: 1, gap: space.md },
  options: { gap: space.md, marginTop: space.md },
  actions: { gap: space.md, marginTop: space.lg },
});
