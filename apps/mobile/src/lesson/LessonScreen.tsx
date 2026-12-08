// Pantalla de la lección: pinta el estado del reductor de @euskera/core, registra un `answer` por respuesta
// y el `lesson_done` al final. El XP del resumen sale del estado derivado, no de un contador propio.
import {
  instant,
  lessonDone,
  lessonKey,
  lessonReducer,
  lessonStart,
  lessonSummary,
  practiced,
  type LessonAction,
  type Verdict,
} from "@euskera/core";
import type { Lesson, Pack } from "@euskera/schema";
import { router } from "expo-router";
import { useEffect, useMemo, useReducer, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { playable, renderExercise } from "../exercises";
import { useProgress } from "../progress/ProgressProvider";
import { Button } from "../ui/Button";
import { ProgressBar } from "../ui/ProgressBar";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";

type Props = { pack: Pack; unitId: string; lesson: Lesson };

export function LessonScreen({ pack, unitId, lesson }: Props) {
  const progress = useProgress();
  const exercises = useMemo(() => lesson.exercises.filter(playable), [lesson]);
  const sentences = useMemo(() => new Map(pack.sentences.map((s) => [s.id as string, s])), [pack]);
  // El contenido viene incluido en la app: la lección está cargada desde el primer render.
  const [state, dispatch] = useReducer(lessonReducer, null, () =>
    lessonReducer(lessonStart, { type: "loaded", total: exercises.length, lives: progress.lives, at: instant(Date.now()) }),
  );
  const [xpBefore] = useState(progress.xp);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    // Vuelve al camino que abrió la lección; si se entró por el enlace, no hay a dónde volver.
    if (state.status !== "done" && state.status !== "quit") return;
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, [state.status]);

  async function answer(verdict: Verdict) {
    if (state.status !== "asking") return;
    const exercise = exercises[state.index];
    dispatch({ type: "answer", verdict });
    setSaving(true);
    const sentence = "sentence" in exercise ? sentences.get(exercise.sentence) : undefined;
    await progress.record({ type: "answer", verdict: verdict.kind, ...(sentence ? practiced(sentence) : { words: [], tags: [] }) });
    setSaving(false);
  }

  async function next() {
    const action: LessonAction = { type: "continue", lives: progress.lives, at: instant(Date.now()) };
    const after = lessonReducer(state, action);
    if (after.status === "summary") {
      setSaving(true);
      await progress.record(lessonDone(after, lessonKey(unitId, lesson.id)));
      setSaving(false);
    }
    dispatch(action);
  }

  if (state.status === "summary" || state.status === "done") {
    const { accuracy, ms } = lessonSummary(state);
    const seconds = Math.round(ms / 1000);
    return (
      <SafeAreaView style={styles.center}>
        <Text variant="title" accessibilityRole="header">¡Lección terminada!</Text>
        <View style={styles.stats} accessible>
          <Text testID="summary-xp" variant="heading">{`+${progress.xp - xpBefore} XP`}</Text>
          <Text testID="summary-accuracy">{`Precisión: ${Math.round(accuracy * 100)} %`}</Text>
          <Text testID="summary-time">{`Tiempo: ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`}</Text>
        </View>
        <Button testID="finish" label="Continuar" onPress={() => dispatch({ type: "finish" })} />
      </SafeAreaView>
    );
  }

  if (state.status === "out_of_lives") {
    const at = progress.nextLifeAt && new Date(progress.nextLifeAt).toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" });
    return (
      <SafeAreaView style={styles.center}>
        <Text testID="out-of-lives" variant="title" accessibilityRole="header">Te has quedado sin vidas</Text>
        {at && <Text color="textMuted">{`Recuperas una a las ${at}.`}</Text>}
        <Button testID="quit" label="Salir" onPress={() => dispatch({ type: "quit" })} />
      </SafeAreaView>
    );
  }

  if (state.status !== "asking" && state.status !== "answered" && state.status !== "explaining") return null;

  const verdict = "verdict" in state ? state.verdict : null;

  return (
    <SafeAreaView style={styles.flex}>
      <View style={styles.top}>
        <Button testID="quit" variant="secondary" label="Salir" onPress={() => dispatch({ type: "quit" })} />
        <View style={styles.flex}>
          <ProgressBar value={state.index / state.total} accessibilityLabel={`Pregunta ${state.index + 1} de ${state.total}`} />
        </View>
        <Text testID="lives" accessibilityLabel={`${progress.lives} vidas`}>{`♥ ${progress.lives}`}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View key={state.index} style={styles.exercise}>
          {renderExercise(exercises[state.index], { sentences, locked: verdict !== null, onAnswer: answer })}
        </View>
        {verdict && <Feedback verdict={verdict} />}
        {verdict && <Button testID="continue" label="Continuar" disabled={saving} onPress={next} />}
      </ScrollView>
    </SafeAreaView>
  );
}

function Feedback({ verdict }: { verdict: Verdict }) {
  const ok = verdict.kind !== "wrong";
  return (
    <View testID="feedback" accessibilityLiveRegion="polite" style={styles.feedback}>
      <Text testID="verdict" variant="heading" color={ok ? "success" : "danger"}>
        {verdict.kind === "correct" ? "¡Bien!" : verdict.kind === "typo" ? "Bien, con una errata" : "No es correcto"}
      </Text>
      {verdict.kind === "typo" && <Text>{"Se escribe "}<Text eu variant="label">{verdict.expected}</Text></Text>}
      {verdict.kind === "wrong" && (
        <>
          <Text>{"Respuesta correcta: "}<Text testID="best" variant="label">{verdict.best}</Text></Text>
          {verdict.why && <Text testID="why">{verdict.why}</Text>}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, justifyContent: "center", padding: space.xl, gap: space.lg },
  stats: { gap: space.sm },
  top: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.xl, paddingTop: space.md },
  body: { padding: space.xl, gap: space.lg },
  exercise: { gap: space.md },
  feedback: { gap: space.sm },
});
