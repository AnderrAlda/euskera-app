// /historia?h=<id> (P55): la historia se cuenta paso a paso. Cada línea sale con su personaje y su audio; las preguntas
// de comprensión usan los ejercicios de la lección y cuentan para el repaso como práctica (fallar no cuesta vidas).
import { exercisePractice, type Verdict, writtenInstead } from "@euskera/core";
import type { Pack, Story } from "@euskera/schema";
import { router, useLocalSearchParams } from "expo-router";
import { type ComponentRef, useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, Vibration, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { spokenOnShow } from "../audio/clips";
import { stopAudio, useSentenceAudio } from "../audio/player";
import { usePinnedPack } from "../course/updates";
import { ExerciseView, playableWith } from "../exercises";
import { storySteps, type StoryStep } from "../extra/stories/story";
import { answersInEu, Feedback } from "../lesson/LessonScreen";
import { useProgress } from "../progress/ProgressProvider";
import { loadSettings, skillsOff } from "../settings/settings";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";

const back = () => (router.canGoBack() ? router.back() : router.replace("/practica"));

export default function Historia() {
  const { h } = useLocalSearchParams<{ h?: string }>();
  const pack = usePinnedPack();
  const story = pack?.stories.find((s) => s.id === h);
  if (!pack) return null;
  if (!story) {
    return (
      <SafeAreaView style={styles.center}>
        <Text testID="story-missing" variant="heading" accessibilityRole="alert">Esta historia no existe.</Text>
        <Button testID="story-back" variant="secondary" label="Volver" onPress={back} />
      </SafeAreaView>
    );
  }
  return <Reader key={`${pack.version}/${story.id}`} pack={pack} story={story} />;
}

function Reader({ pack, story }: { pack: Pack; story: Story }) {
  const progress = useProgress();
  const audio = useSentenceAudio(pack);
  const sentences = useMemo(() => new Map(pack.sentences.map((s) => [s.id as string, s])), [pack]);
  const words = useMemo(() => new Map(pack.words.map((w) => [w.id as string, w])), [pack]);
  const characters = useMemo(() => new Map(pack.characters.map((c) => [c.id as string, c])), [pack]);
  const images = useMemo(() => new Map(Object.entries(pack.images ?? {})), [pack]);
  // Los pasos se fijan al abrir, como el plan de una lección.
  const [steps] = useState(() => storySteps(story, sentences, playableWith(audio), writtenInstead(skillsOff(loadSettings(), Date.now()))));
  const [shown, setShown] = useState(1);
  const [verdicts, setVerdicts] = useState<ReadonlyMap<number, Verdict>>(new Map());
  const [done, setDone] = useState(false);
  // Las preguntas ya respondidas, de forma síncrona: un doble toque llega antes del re-render que bloquea el ejercicio.
  const answered = useRef(new Set<number>());
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  const current = steps[shown - 1];
  // Cada paso suena al aparecer (salvo con el sonido quitado): la línea entera o la frase en euskera de la pregunta.
  useEffect(() => {
    const id = !current ? null : current.kind === "line" ? current.sentence.id : spokenOnShow(current.exercise);
    if (id && loadSettings().sound) audio.play(id);
  }, [current, audio]);
  useEffect(() => stopAudio, []);

  const asks = steps.filter((s) => s.kind === "ask").length;
  if (done || !current) {
    const right = [...verdicts.values()].filter((v) => v.kind !== "wrong").length;
    return (
      <SafeAreaView style={styles.center}>
        <Text testID="story-done" variant="title" accessibilityRole="header">¡Historia terminada!</Text>
        {asks > 0 && <Text testID="story-score">{`${right} de ${asks} ${asks === 1 ? "pregunta" : "preguntas"} bien`}</Text>}
        <Button testID="story-back" label="Volver" onPress={back} />
      </SafeAreaView>
    );
  }

  const answer = async (at: number, step: Extract<StoryStep, { kind: "ask" }>, verdict: Verdict) => {
    if (answered.current.has(at)) return;
    answered.current.add(at);
    try {
      const seen = exercisePractice(step.exercise, sentences, words);
      // Primero se guarda: si falla, la pregunta sigue sin responder.
      await progress.record({ type: "answer", verdict: verdict.kind, words: seen.words, tags: seen.tags, practice: true });
      setVerdicts((m) => new Map(m).set(at, verdict));
      if (verdict.kind === "wrong" && loadSettings().vibration) Vibration.vibrate(50);
    } catch {
      answered.current.delete(at);
    }
  };
  const waiting = current.kind === "ask" && !verdicts.has(shown - 1);
  const next = () => (shown < steps.length ? setShown((n) => n + 1) : setDone(true));

  return (
    <SafeAreaView style={styles.flex}>
      <View style={styles.top}>
        <Text variant="heading" accessibilityRole="header" style={styles.flex}>{story.title}</Text>
        <Button testID="story-quit" variant="secondary" label="Salir" onPress={back} />
      </View>
      <ScrollView ref={scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" onContentSizeChange={() => scroll.current?.scrollToEnd()}>
        {/* `key` por índice: los pasos no cambian mientras la historia está abierta. */}
        {steps.slice(0, shown).map((step, i) =>
          step.kind === "line" ? (
            // La línea nueva se anuncia al lector de pantalla al aparecer.
            <Card key={i} testID={`story-line-${i}`}>
              <View style={styles.line} accessibilityLiveRegion="polite" aria-live="polite">
                {step.sentence.speaker && characters.has(step.sentence.speaker) && (
                  <Text variant="label" color="textMuted">{characters.get(step.sentence.speaker)!.name}</Text>
                )}
                <Text eu>{step.sentence.eu}</Text>
                {audio.has(step.sentence.id) && (
                  <Button testID={`story-listen-${i}`} variant="secondary" label="Escuchar" accessibilityLabel={`Escuchar «${step.sentence.eu}»`} onPress={() => audio.play(step.sentence.id)} />
                )}
              </View>
            </Card>
          ) : (
            <View key={i} testID={`story-ask-${i}`} style={styles.ask}>
              <Text variant="label" color="textMuted">Pregunta</Text>
              <ExerciseView
                exercise={step.exercise}
                sentences={sentences}
                words={words}
                characters={characters}
                images={images}
                audio={audio}
                locked={verdicts.has(i)}
                onAnswer={(v) => void answer(i, step, v)}
              />
              <View testID={i === shown - 1 ? "feedback" : undefined} accessibilityLiveRegion="polite" aria-live="polite" style={styles.ask}>
                {verdicts.has(i) && <Feedback verdict={verdicts.get(i)!} eu={answersInEu(step.exercise)} />}
              </View>
            </View>
          ),
        )}
        {!waiting && (
          <Button testID="story-next" label={shown < steps.length ? "Continuar" : "Terminar"} onPress={next} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, justifyContent: "center", gap: space.lg, padding: space.xl },
  top: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.xl, paddingTop: space.md },
  body: { padding: space.xl, gap: space.md },
  line: { gap: space.xs },
  ask: { gap: space.sm },
});
