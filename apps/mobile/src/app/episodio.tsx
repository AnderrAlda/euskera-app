// /episodio?e=<id> (P56): un episodio del programa de audio. Primero se escucha entero, segmento a segmento, como una
// radio (el texto se puede enseñar); al final llegan las preguntas, que cuentan para el repaso como práctica.
import { exercisePractice, type Verdict, writtenInstead } from "@euskera/core";
import type { AudioEpisode, Exercise, Pack } from "@euskera/schema";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { ScrollView, StyleSheet, Vibration, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { spokenOnShow } from "../audio/clips";
import { playInBackground, stopAudio, useSentenceAudio } from "../audio/player";
import { usePinnedPack } from "../course/updates";
import { ExerciseView, playableWith } from "../exercises";
import { episodeQuestions, episodeSegments, radio, type RadioAction } from "../extra/episodes/episode";
import { answersInEu, Feedback } from "../lesson/LessonScreen";
import { useProgress } from "../progress/ProgressProvider";
import { loadSettings, skillsOff } from "../settings/settings";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";

const back = () => (router.canGoBack() ? router.back() : router.replace("/practica"));

export default function Episodio() {
  const { e } = useLocalSearchParams<{ e?: string }>();
  const pack = usePinnedPack();
  const episode = pack?.episodes.find((x) => x.id === e);
  if (!pack) return null;
  if (!episode) {
    return (
      <SafeAreaView style={styles.center}>
        <Text testID="episode-missing" variant="heading" accessibilityRole="alert">Este episodio no existe.</Text>
        <Button testID="episode-back" variant="secondary" label="Volver" onPress={back} />
      </SafeAreaView>
    );
  }
  return <Player key={`${pack.version}/${episode.id}`} pack={pack} episode={episode} />;
}

function Player({ pack, episode }: { pack: Pack; episode: AudioEpisode }) {
  const audio = useSentenceAudio(pack);
  const sentences = useMemo(() => new Map(pack.sentences.map((s) => [s.id as string, s])), [pack]);
  const characters = useMemo(() => new Map(pack.characters.map((c) => [c.id as string, c])), [pack]);
  const segments = useMemo(() => episodeSegments(episode, sentences), [episode, sentences]);
  // Las preguntas se fijan al abrir, como el plan de una lección.
  const [questions] = useState(() => episodeQuestions(episode, playableWith(audio), writtenInstead(skillsOff(loadSettings(), Date.now()))));
  const [state, dispatch] = useReducer((s: ReturnType<typeof radio>, a: RadioAction) => radio(s, a, segments.length), { at: 0, playing: false });
  const [text, setText] = useState(false);
  const [asking, setAsking] = useState(false);

  // Mientras el episodio está abierto el audio sigue con el iPhone bloqueado; al salir se calla.
  useEffect(() => {
    playInBackground(true);
    return () => {
      stopAudio();
      playInBackground(false);
    };
  }, []);

  // Suena el segmento en el que está; al acabar pasa al siguiente. Una parte sin clip se salta.
  const { at, playing } = state;
  const current = segments[at];
  useEffect(() => {
    if (!playing || !current) return stopAudio();
    if (!audio.has(current.id)) return dispatch({ ended: at });
    audio.play(current.id, () => dispatch({ ended: at }));
  }, [playing, at, current, audio]);

  if (asking) return <Questions pack={pack} title={episode.title} questions={questions} />;

  const ended = !current;
  const speaker = current?.speaker ? characters.get(current.speaker)?.name : undefined;
  return (
    <SafeAreaView style={styles.flex}>
      <View style={styles.top}>
        <Text variant="heading" accessibilityRole="header" style={styles.flex}>{episode.title}</Text>
        <Button testID="episode-quit" variant="secondary" label="Salir" onPress={back} />
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        <Card>
          <View style={styles.gap} accessibilityLiveRegion="polite" aria-live="polite">
            <Text testID="episode-part" variant="label" color="textMuted">
              {ended ? "Programa terminado" : `Parte ${state.at + 1} de ${segments.length}${state.playing ? " · sonando" : ""}`}
            </Text>
            {speaker && <Text variant="heading">{speaker}</Text>}
            {text && current && <Text testID="episode-text" eu>{current.eu}</Text>}
          </View>
        </Card>
        <View style={styles.controls}>
          <Button testID="episode-prev" variant="secondary" label="Anterior" accessibilityLabel="Parte anterior" disabled={state.at === 0} onPress={() => dispatch("prev")} />
          <Button
            testID="episode-play"
            label={state.playing ? "Pausa" : ended ? "Volver a escuchar" : "Escuchar"}
            onPress={() => dispatch(state.playing ? "pause" : "play")}
          />
          <Button testID="episode-next" variant="secondary" label="Siguiente" accessibilityLabel="Parte siguiente" disabled={ended} onPress={() => dispatch("next")} />
        </View>
        <Button testID="episode-text-toggle" variant="secondary" label={text ? "Ocultar el texto" : "Ver el texto"} onPress={() => setText((t) => !t)} />
        {ended && questions.length > 0 && <Button testID="episode-to-questions" label="A las preguntas" onPress={() => setAsking(true)} />}
        {ended && questions.length === 0 && <Button testID="episode-back" label="Volver" onPress={back} />}
      </ScrollView>
    </SafeAreaView>
  );
}

/** Las preguntas del final, una tras otra, con los ejercicios de la lección. */
function Questions({ pack, title, questions }: { pack: Pack; title: string; questions: Exercise[] }) {
  const progress = useProgress();
  const audio = useSentenceAudio(pack);
  const sentences = useMemo(() => new Map(pack.sentences.map((s) => [s.id as string, s])), [pack]);
  const words = useMemo(() => new Map(pack.words.map((w) => [w.id as string, w])), [pack]);
  const characters = useMemo(() => new Map(pack.characters.map((c) => [c.id as string, c])), [pack]);
  const images = useMemo(() => new Map(Object.entries(pack.images ?? {})), [pack]);
  const [at, setAt] = useState(0);
  const [verdicts, setVerdicts] = useState<ReadonlyMap<number, Verdict>>(new Map());
  // Las ya respondidas, de forma síncrona: un doble toque llega antes del re-render que bloquea el ejercicio.
  const answered = useRef(new Set<number>());

  const exercise = questions[at];
  useEffect(() => {
    const id = exercise ? spokenOnShow(exercise) : null;
    if (id && loadSettings().sound) audio.play(id);
  }, [exercise, audio]);

  if (!exercise) {
    const right = [...verdicts.values()].filter((v) => v.kind !== "wrong").length;
    return (
      <SafeAreaView style={styles.center}>
        <Text testID="episode-done" variant="title" accessibilityRole="header">¡Episodio terminado!</Text>
        <Text testID="episode-score">{`${right} de ${questions.length} ${questions.length === 1 ? "pregunta" : "preguntas"} bien`}</Text>
        <Button testID="episode-back" label="Volver" onPress={back} />
      </SafeAreaView>
    );
  }

  const answer = async (verdict: Verdict) => {
    if (answered.current.has(at)) return;
    answered.current.add(at);
    try {
      const seen = exercisePractice(exercise, sentences, words);
      // Primero se guarda: si falla, la pregunta sigue sin responder.
      await progress.record({ type: "answer", verdict: verdict.kind, words: seen.words, tags: seen.tags, practice: true });
      setVerdicts((m) => new Map(m).set(at, verdict));
      if (verdict.kind === "wrong" && loadSettings().vibration) Vibration.vibrate(50);
    } catch {
      answered.current.delete(at);
    }
  };
  const verdict = verdicts.get(at);

  return (
    <SafeAreaView style={styles.flex}>
      <View style={styles.top}>
        <Text variant="heading" accessibilityRole="header" style={styles.flex}>{title}</Text>
        <Button testID="episode-quit" variant="secondary" label="Salir" onPress={back} />
      </View>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Text testID="episode-question" variant="label" color="textMuted">{`Pregunta ${at + 1} de ${questions.length}`}</Text>
        <ExerciseView
          key={at}
          exercise={exercise}
          sentences={sentences}
          words={words}
          characters={characters}
          images={images}
          audio={audio}
          locked={verdict !== undefined}
          onAnswer={(v) => void answer(v)}
        />
        <View testID="feedback" accessibilityLiveRegion="polite" aria-live="polite" style={styles.gap}>
          {verdict && <Feedback verdict={verdict} eu={answersInEu(exercise)} />}
        </View>
        {verdict && <Button testID="episode-continue" label={at + 1 < questions.length ? "Continuar" : "Terminar"} onPress={() => setAt((n) => n + 1)} />}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, justifyContent: "center", gap: space.lg, padding: space.xl },
  top: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.xl, paddingTop: space.md },
  body: { padding: space.xl, gap: space.md },
  gap: { gap: space.sm },
  controls: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
