// /examen?e=<id> (P59): simulacro de examen de perfil lingüístico, parte a parte, con un resultado orientativo al final.
// Es preparación: las respuestas cuentan como práctica (fallar no cuesta vidas) y la app nunca lo presenta como certificado.
import { exercisePractice, type Verdict, writtenInstead } from "@euskera/core";
import type { ExamSet, Pack } from "@euskera/schema";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, Vibration, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { spokenOnShow } from "../audio/clips";
import { stopAudio, useSentenceAudio } from "../audio/player";
import { usePinnedPack } from "../course/updates";
import { ExerciseView, playableWith } from "../exercises";
import { type ExamBand, examResult, examSteps, NOT_A_CERTIFICATE, PARTS } from "../extra/exam/exam";
import { answersInEu, Feedback } from "../lesson/LessonScreen";
import { useProgress } from "../progress/ProgressProvider";
import { loadSettings, skillsOff } from "../settings/settings";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";

const back = () => (router.canGoBack() ? router.back() : router.replace("/practica"));

const BAND: Record<ExamBand, string> = {
  ready: "Vas bien encaminado: todas las partes al 70 % o más.",
  close: "Te falta poco: repasa las partes más flojas y vuelve a intentarlo.",
  keep: "Sigue practicando: menos de la mitad bien. Las lecciones y los repasos te prepararán.",
};

export default function Examen() {
  const { e } = useLocalSearchParams<{ e?: string }>();
  const pack = usePinnedPack();
  const exam = pack?.exams.find((x) => x.id === e);
  if (!pack) return null;
  if (!exam) {
    return (
      <SafeAreaView style={styles.center}>
        <Text testID="exam-missing" variant="heading" accessibilityRole="alert">Este simulacro no existe.</Text>
        <Button testID="exam-back" variant="secondary" label="Volver" onPress={back} />
      </SafeAreaView>
    );
  }
  return <Mock key={`${pack.version}/${exam.id}`} pack={pack} exam={exam} />;
}

function Mock({ pack, exam }: { pack: Pack; exam: ExamSet }) {
  const progress = useProgress();
  const audio = useSentenceAudio(pack);
  const sentences = useMemo(() => new Map(pack.sentences.map((s) => [s.id as string, s])), [pack]);
  const words = useMemo(() => new Map(pack.words.map((w) => [w.id as string, w])), [pack]);
  const characters = useMemo(() => new Map(pack.characters.map((c) => [c.id as string, c])), [pack]);
  const images = useMemo(() => new Map(Object.entries(pack.images ?? {})), [pack]);
  // Las preguntas se fijan al abrir. Con la escucha o el habla desactivadas no se cambian por la versión escrita:
  // esa parte queda sin practicar y el resultado lo dice.
  const [steps] = useState(() => {
    const playable = playableWith(audio);
    const swap = writtenInstead(skillsOff(loadSettings(), Date.now()));
    return examSteps(exam, (x) => playable(x) && swap(x) === x);
  });
  const [started, setStarted] = useState(false);
  const [at, setAt] = useState(0);
  const [verdicts, setVerdicts] = useState<Verdict["kind"][]>([]);
  const [last, setLast] = useState<Verdict | null>(null);
  // Respondida ya, de forma síncrona: un doble toque llega antes del re-render que bloquea el ejercicio.
  const answered = useRef(-1);

  const current = started ? steps[at] : undefined;
  useEffect(() => {
    const id = current ? spokenOnShow(current.exercise) : null;
    if (id && loadSettings().sound) audio.play(id);
  }, [current, audio]);
  useEffect(() => stopAudio, []);

  if (!started) {
    return (
      <SafeAreaView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.body}>
          <Text variant="title" accessibilityRole="header">{exam.title}</Text>
          <Text testID="exam-disclaimer">{NOT_A_CERTIFICATE}</Text>
          <Text color="textMuted">{`${steps.length} ${steps.length === 1 ? "pregunta" : "preguntas"}, en el orden de la prueba:`}</Text>
          {exam.sections.map((s) => (
            <Text key={s.part} testID={`exam-part-${s.part}`}>{`· ${PARTS[s.part].title} (${PARTS[s.part].eu})`}</Text>
          ))}
          {steps.length > 0 ? (
            <Button testID="exam-start" label="Empezar el simulacro" onPress={() => setStarted(true)} />
          ) : (
            <Text testID="exam-empty">Ahora no se puede plantear ninguna pregunta. Revisa en los ajustes si tienes la escucha o el habla desactivadas.</Text>
          )}
          <Button testID="exam-back" variant="secondary" label="Volver" onPress={back} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (!current) {
    const r = examResult(exam, steps, verdicts);
    return (
      <SafeAreaView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.body}>
          <Text testID="exam-done" variant="title" accessibilityRole="header">Resultado orientativo</Text>
          <Text testID="exam-score" variant="heading">{`${r.right} de ${r.total} bien`}</Text>
          {r.parts.map((p) => (
            <Text key={p.part} testID={`exam-result-${p.part}`}>{`${PARTS[p.part].title}: ${p.right} de ${p.total}`}</Text>
          ))}
          {r.skipped.map((part) => (
            <Text key={part} testID={`exam-skipped-${part}`} color="textMuted">{`${PARTS[part].title}: sin practicar`}</Text>
          ))}
          <Card testID={`exam-band-${r.band}`}>
            <Text>{BAND[r.band]}</Text>
          </Card>
          <Text color="textMuted">{NOT_A_CERTIFICATE}</Text>
          <Button testID="exam-back" label="Volver" onPress={back} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  const answer = async (verdict: Verdict) => {
    if (answered.current === at) return;
    answered.current = at;
    try {
      const seen = exercisePractice(current.exercise, sentences, words);
      // Primero se guarda: si falla, la pregunta sigue sin responder.
      await progress.record({ type: "answer", verdict: verdict.kind, words: seen.words, tags: seen.tags, practice: true });
      setVerdicts((v) => [...v, verdict.kind]);
      setLast(verdict);
      if (verdict.kind === "wrong" && loadSettings().vibration) Vibration.vibrate(50);
    } catch {
      answered.current = -1;
    }
  };
  const next = () => {
    setLast(null);
    setAt((n) => n + 1);
  };
  const part = PARTS[current.part];

  return (
    <SafeAreaView style={styles.flex}>
      <View style={styles.top}>
        {/* El cambio de parte y de pregunta se anuncia al lector de pantalla. */}
        <View style={styles.flex} accessibilityLiveRegion="polite" aria-live="polite">
          <Text testID="exam-section" variant="heading" accessibilityRole="header">{`${part.title} · ${part.eu}`}</Text>
          <Text testID="exam-progress" color="textMuted">{`Pregunta ${at + 1} de ${steps.length}`}</Text>
        </View>
        <Button testID="exam-quit" variant="secondary" label="Salir" onPress={back} />
      </View>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <ExerciseView
          key={at}
          exercise={current.exercise}
          sentences={sentences}
          words={words}
          characters={characters}
          images={images}
          audio={audio}
          locked={last !== null}
          onAnswer={(v) => void answer(v)}
        />
        <View testID="feedback" accessibilityLiveRegion="polite" aria-live="polite" style={styles.body}>
          {last && <Feedback verdict={last} eu={answersInEu(current.exercise)} />}
        </View>
        {last && <Button testID="exam-next" label={at + 1 < steps.length ? "Continuar" : "Ver el resultado"} onPress={next} />}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, justifyContent: "center", gap: space.lg, padding: space.xl },
  top: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.xl, paddingTop: space.md },
  body: { padding: space.xl, gap: space.md },
});
