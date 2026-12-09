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
import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ExerciseView, playable } from "../exercises";
import { useProgress } from "../progress/ProgressProvider";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { ProgressBar } from "../ui/ProgressBar";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";

type Props = { pack: Pack; unitId: string; lesson: Lesson };

export function LessonScreen({ pack, unitId, lesson }: Props) {
  const progress = useProgress();
  const exercises = useMemo(() => lesson.exercises.filter(playable), [lesson]);
  const sentences = useMemo(() => new Map(pack.sentences.map((s) => [s.id as string, s])), [pack]);
  const words = useMemo(() => new Map(pack.words.map((w) => [w.id as string, w])), [pack]);
  const characters = useMemo(() => new Map(pack.characters.map((c) => [c.id as string, c])), [pack]);
  // El contenido viene incluido en la app: la lección está cargada desde el primer render.
  const [state, dispatch] = useReducer(lessonReducer, null, () =>
    lessonReducer(lessonStart, { type: "loaded", total: exercises.length, lives: progress.lives, at: instant(Date.now()) }),
  );
  const [xpBefore] = useState(progress.xp);
  const [saving, setSaving] = useState(false);
  // Cerrojo síncrono: un doble toque llega antes del re-render que deshabilita el botón,
  // y cada respuesta y cada lección deben quedar en el registro una sola vez.
  const busy = useRef(false);
  async function guarded(work: () => Promise<void>) {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      await work();
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  useEffect(() => {
    // Vuelve al camino que abrió la lección; si se entró por el enlace, no hay a dónde volver.
    if (state.status !== "done" && state.status !== "quit") return;
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, [state.status]);

  const answer = (verdict: Verdict) =>
    guarded(async () => {
      if (state.status !== "asking") return;
      const exercise = exercises[state.index];
      // Lo practicado: la frase del ejercicio, el turno que se completa o las palabras emparejadas.
      const sentence =
        "sentence" in exercise ? sentences.get(exercise.sentence)
        : exercise.kind === "complete_dialogue" ? sentences.get(exercise.turns[exercise.blankTurn])
        : undefined;
      const seen =
        sentence ? practiced(sentence)
        : exercise.kind === "match_pairs" ? { words: exercise.words.map((w) => words.get(w)!.lemma), tags: [] }
        : { words: [], tags: [] };
      dispatch({ type: "answer", verdict });
      await progress.record({ type: "answer", verdict: verdict.kind, ...seen });
    });

  const next = () =>
    guarded(async () => {
      const action: LessonAction = { type: "continue", lives: progress.lives, at: instant(Date.now()) };
      const after = lessonReducer(state, action);
      if (after === state) return;
      if (after.status === "summary") await progress.record(lessonDone(after, lessonKey(unitId, lesson.id)));
      dispatch(action);
    });

  const quit = () => !busy.current && dispatch({ type: "quit" });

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
        <Button testID="quit" label="Salir" onPress={quit} />
      </SafeAreaView>
    );
  }

  if (state.status !== "asking" && state.status !== "answered" && state.status !== "explaining") return null;

  const verdict = "verdict" in state ? state.verdict : null;
  const current = exercises[state.index];
  // La respuesta esperada está en el idioma al que se traduce; así el lector de pantalla la lee con su voz.
  const answerInEu = "to" in current ? current.to === "eu" : current.kind === "fill_blank" || current.kind === "complete_dialogue";
  // La nota cultural de la frase sale tras responder, para no dar pistas antes.
  const note = verdict && "sentence" in current ? sentences.get(current.sentence)?.note : undefined;

  return (
    <SafeAreaView style={styles.flex}>
      <View style={styles.top}>
        <Button testID="quit" variant="secondary" label="Salir" disabled={saving} onPress={quit} />
        <View style={styles.flex}>
          <ProgressBar value={state.index / state.total} accessibilityLabel={`Pregunta ${state.index + 1} de ${state.total}`} />
        </View>
        <Text testID="lives" accessibilityLabel={`${progress.lives} vidas`}>{`♥ ${progress.lives}`}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View key={state.index} style={styles.exercise}>
          <ExerciseView exercise={current} sentences={sentences} words={words} characters={characters} locked={verdict !== null} onAnswer={answer} />
        </View>
        {/* La región viva existe siempre: el lector anuncia lo que entra en ella, no lo que se monta ya lleno. */}
        <View testID="feedback" accessibilityLiveRegion="polite" aria-live="polite" style={styles.feedback}>
          {verdict && <Feedback verdict={verdict} eu={answerInEu} />}
        </View>
        {note && (
          <Card testID="cultural-note">
            <Text variant="label" color="textMuted">Nota cultural</Text>
            <Text>{note}</Text>
          </Card>
        )}
        {verdict && <Button testID="continue" label="Continuar" disabled={saving} onPress={next} />}
      </ScrollView>
    </SafeAreaView>
  );
}

function Feedback({ verdict, eu }: { verdict: Verdict; eu: boolean }) {
  const ok = verdict.kind !== "wrong";
  return (
    <>
      <Text testID="verdict" variant="heading" color={ok ? "success" : "danger"}>
        {verdict.kind === "correct" ? "¡Bien!" : verdict.kind === "typo" ? "Bien, con una errata" : "No es correcto"}
      </Text>
      {verdict.kind === "typo" && <Text>{"Se escribe "}<Text eu={eu} variant="label">{verdict.expected}</Text></Text>}
      {verdict.kind === "wrong" && (
        <>
          <Text>{"Respuesta correcta: "}<Text testID="best" eu={eu} variant="label">{verdict.best}</Text></Text>
          {verdict.why && <Text testID="why">{verdict.why}</Text>}
        </>
      )}
    </>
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
