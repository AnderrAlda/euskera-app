// Pantalla de la lección: pinta el estado del reductor de @euskera/core, registra un `answer` por respuesta
// y el `lesson_done` al final (en práctica, `practice_done`, que devuelve una vida). El XP del resumen sale del estado derivado, no de un contador propio.
// Tras responder explica el fallo o enseña la otra forma; al final, la revisión agrupa los fallos (P19).
// Tipos (P24): la maestría va sin pistas, el repaso de unidad sale de `lessonPlan` y un salto suspendido no se registra.
// Práctica (P27): la misma pantalla con una sesión ya generada; sus respuestas cuentan, pero no es una lección hecha.
import {
  exercisePractice,
  instant,
  isBoosted,
  isReported,
  lessonChest,
  lessonDone,
  lessonKey,
  lessonPlan,
  lessonReducer,
  lessonReward,
  lessonStart,
  lessonSummary,
  PLAN_FEATURES,
  reportEvent,
  reviewGroups,
  RULES,
  showsHints,
  type LessonAction,
  type PlannedExercise,
  type ProgressEvent,
  type Verdict,
  writtenInstead,
} from "@euskera/core";
import type { Exercise, Lesson, Pack } from "@euskera/schema";
import { router } from "expo-router";
import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { ScrollView, StyleSheet, Vibration, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { GRAMMAR } from "../course/guide";
import { spokenOnShow } from "../audio/clips";
import { stopAudio, useSentenceAudio } from "../audio/player";
import { ExerciseView, playableWith } from "../exercises";
import { Hints } from "../exercises/Prompt";
import { useProgress } from "../progress/ProgressProvider";
import { loadSettings, skillsOff } from "../settings/settings";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { ProgressBar } from "../ui/ProgressBar";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";
import { LessonChest, RewardBreakdown } from "../rewards/Chest";
import { Shop } from "../rewards/Shop";
import { Report } from "./Report";
import { cuenta, nombres } from "../ui/nombres";
import { usePlan } from "../premium/entitlement";

type Props = { pack: Pack } & ({ unitId: string; lesson: Lesson } | { practice: PlannedExercise[] });

// La respuesta esperada está en el idioma al que se traduce; así el lector de pantalla la lee con su voz.
export const answersInEu = (e: Exercise) =>
  "to" in e ? e.to === "eu" : ["fill_blank", "complete_dialogue", "listen_type", "listen_choose"].includes(e.kind);

export function LessonScreen(props: Props) {
  const { pack } = props;
  const lesson = "lesson" in props ? props.lesson : null;
  const kind = lesson?.kind ?? "lesson";
  const progress = useProgress();
  // La práctica se puede hacer sin vidas: sus fallos no cuestan ninguna (#126). Con premium (P66), las lecciones tampoco.
  const unlimited = PLAN_FEATURES[usePlan()].unlimitedLives;
  const livesNow = lesson && !unlimited ? progress.lives : RULES.MAX_LIVES;
  const sentences = useMemo(() => new Map(pack.sentences.map((s) => [s.id as string, s])), [pack]);
  const audio = useSentenceAudio(pack);
  // El plan se fija al abrir: lo que se responde durante la lección no reordena el repaso.
  const [plan] = useState(() =>
    "lesson" in props
      ? lessonPlan(pack.units.find((u) => u.id === props.unitId)!, props.lesson, sentences, progress.events, playableWith(audio), writtenInstead(skillsOff(loadSettings(), Date.now())))
      : props.practice,
  );
  const exercises = useMemo(() => plan.map((p) => p.exercise), [plan]);
  const words = useMemo(() => new Map(pack.words.map((w) => [w.id as string, w])), [pack]);
  const characters = useMemo(() => new Map(pack.characters.map((c) => [c.id as string, c])), [pack]);
  const images = useMemo(() => new Map(Object.entries(pack.images ?? {})), [pack]);
  // El contenido viene incluido en la app: la lección está cargada desde el primer render.
  const [state, dispatch] = useReducer(lessonReducer, null, () =>
    lessonReducer(lessonStart, { type: "loaded", kind, total: exercises.length, lives: livesNow, at: instant(Date.now()) }),
  );
  const [xpBefore] = useState(progress.xp);
  // Si el practice_done de esta práctica devolvió una vida (no la regeneración por tiempo ni una recarga).
  const [lifeBack, setLifeBack] = useState(false);
  const [startedAt] = useState(() => Date.now());
  // El lesson_done que esta lección acaba de registrar (la práctica y los saltos suspendidos no tienen).
  const key = "unitId" in props ? lessonKey(props.unitId, props.lesson.id) : null;
  const finished = useMemo(() => {
    const own = progress.events.filter((e) => e.type === "lesson_done" && e.lesson === key && e.at >= startedAt);
    return (own.at(-1) as Extract<ProgressEvent, { type: "lesson_done" }> | undefined) ?? null;
  }, [key, progress.events, startedAt]);
  const chest = finished && lessonChest(finished);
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

  // La frase en euskera suena al mostrarse el ejercicio (P18), una vez por ejercicio, salvo con el sonido quitado (P20):
  // entonces solo suena al pulsar «Escuchar».
  const asking = state.status === "asking" ? state.index : null;
  useEffect(() => {
    const id = asking === null ? null : spokenOnShow(exercises[asking]);
    if (id && loadSettings().sound) audio.play(id);
  }, [asking, exercises, audio]);
  useEffect(() => stopAudio, []);

  useEffect(() => {
    // Vuelve al camino que abrió la lección; si se entró por el enlace, no hay a dónde volver.
    if (state.status !== "done" && state.status !== "quit") return;
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, [state.status]);

  const answer = (verdict: Verdict) =>
    guarded(async () => {
      if (state.status !== "asking") return;
      // Lo practicado: la frase del ejercicio, el turno que se completa o las palabras emparejadas.
      const seen = exercisePractice(exercises[state.index], sentences, words);
      dispatch({ type: "answer", verdict });
      if (verdict.kind === "wrong" && loadSettings().vibration) Vibration.vibrate(50);
      await progress.record({ type: "answer", verdict: verdict.kind, words: seen.words, tags: seen.tags, ...(lesson ? {} : { practice: true }) });
    });

  const next = () =>
    guarded(async () => {
      const action: LessonAction = { type: "continue", lives: livesNow, at: instant(Date.now()) };
      const after = lessonReducer(state, action);
      if (after === state) return;
      if (after.status === "summary") {
        // Un salto suspendido no deja lesson_done; una práctica terminada deja practice_done.
        const done = "unitId" in props ? lessonDone(after, lessonKey(props.unitId, props.lesson.id)) : ({ type: "practice_done" } as const);
        if (done) await progress.record(done);
        // `progress` es el de este render: las vidas de antes del practice_done.
        if (!lesson) setLifeBack(progress.lives < RULES.MAX_LIVES);
      }
      dispatch(action);
    });

  const quit = () => !busy.current && dispatch({ type: "quit" });

  if (state.status === "summary" || state.status === "done") {
    const { accuracy, ms, passed } = lessonSummary(state);
    const seconds = Math.round(ms / 1000);
    const groups = reviewGroups(state.misses);
    return (
      <SafeAreaView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.summary}>
          <Text testID="summary-title" variant="title" accessibilityRole="header">
            {!lesson ? "¡Práctica terminada!" : kind !== "jump_test" ? "¡Lección terminada!" : passed ? "¡Salto aprobado!" : "Esta vez no ha salido"}
          </Text>
          {kind === "jump_test" && (
            <Text testID="jump-result" color="textMuted">
              {passed
                ? "Las lecciones de esta unidad y de las anteriores quedan saltadas: puedes seguir adelante."
                : "Para saltar hay que acertar el 80 %. Sigue con las lecciones o vuelve a intentarlo cuando quieras."}
            </Text>
          )}
          <View style={styles.stats} accessible>
            <Text testID="summary-xp" variant="heading">{`+${cuenta.xp(progress.xp - xpBefore)}`}</Text>
            <Text testID="summary-accuracy">{`Precisión: ${Math.round(accuracy * 100)} %`}</Text>
            <Text testID="summary-time">{`Tiempo: ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`}</Text>
          </View>
          {finished && (
            <RewardBreakdown
              reward={lessonReward(finished, isBoosted(finished.at, progress.boosts))}
              combo={finished.combo}
            />
          )}
          {chest !== null && <LessonChest coins={chest} />}
          {lifeBack && <Text testID="summary-life">{`♥ +${cuenta.vidas(1)}: la práctica te devuelve el aliento`}</Text>}
          {groups.length > 0 && (
            <View testID="review" style={styles.stats}>
              <Text variant="heading" accessibilityRole="header">Repasa tus fallos</Text>
              {groups.map((g) => (
                <Card key={g.tag ?? "otros"} testID={`review-${g.tag ?? "otros"}`}>
                  <View style={styles.stats}>
                    <Text variant="label" accessibilityRole="header">{g.tag ? GRAMMAR[g.tag] : "Otros fallos"}</Text>
                    {g.misses.map((m) => (
                      <View key={m.index} style={styles.miss}>
                        <Text eu={answersInEu(exercises[m.index])}>{m.verdict.best}</Text>
                        {m.verdict.why && <Text color="textMuted">{m.verdict.why}</Text>}
                      </View>
                    ))}
                  </View>
                </Card>
              ))}
            </View>
          )}
          <Button testID="finish" label="Continuar" onPress={() => dispatch({ type: "finish" })} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (state.status === "out_of_lives") {
    const at = progress.nextLifeAt && new Date(progress.nextLifeAt).toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" });
    return (
      <SafeAreaView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.summary}>
          <Text testID="out-of-lives" variant="title" accessibilityRole="header">
            {progress.lives === 0 ? `Te has quedado sin ${nombres.vidas}` : `Ya tienes ${nombres.vidas}`}
          </Text>
          {at && progress.lives === 0 && (
            <Text color="textMuted">{`Recuperas una a las ${at}. También vuelve una al terminar una práctica, o recárgalas en la tienda.`}</Text>
          )}
          <Button testID="resume" label="Seguir con la lección" disabled={progress.lives === 0} onPress={() => dispatch({ type: "recover" })} />
          {progress.lives === 0 && (
            <Button testID="practice-for-life" variant="secondary" label={`Practicar para recuperar ${nombres.vidas}`} onPress={() => router.push("/practica/personal")} />
          )}
          <Button testID="quit" variant="secondary" label="Salir" onPress={quit} />
          <Button testID="go-premium" variant="secondary" label={`${nombres.vidas} sin límite con ${nombres.premium}`} onPress={() => router.push("/premium")} />
          <Shop />
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (state.status !== "asking" && state.status !== "answered" && state.status !== "explaining") return null;

  const verdict = "verdict" in state ? state.verdict : null;
  const current = exercises[state.index];
  const ref = { version: pack.version, lesson: lessonKey(plan[state.index].unit, plan[state.index].lesson), index: plan[state.index].index };
  const report = (text: string) => guarded(() => progress.record(reportEvent(ref, text)));
  // La nota cultural de la frase sale tras responder, para no dar pistas antes.
  const note = verdict && "sentence" in current ? sentences.get(current.sentence)?.note : undefined;

  return (
    <SafeAreaView style={styles.flex}>
      <View style={styles.top}>
        <Button testID="quit" variant="secondary" label="Salir" disabled={saving} onPress={quit} />
        <View style={styles.flex}>
          <ProgressBar value={state.index / state.total} accessibilityLabel={`Pregunta ${state.index + 1} de ${state.total}`} />
        </View>
        <Text testID="lives" accessibilityLabel={unlimited ? `${nombres.vidas} sin límite` : cuenta.vidas(progress.lives)}>
          {unlimited ? "♥ ∞" : `♥ ${progress.lives}`}
        </Text>
      </View>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View key={state.index} style={styles.exercise}>
          <Hints.Provider value={showsHints(kind)}>
            <ExerciseView exercise={current} sentences={sentences} words={words} characters={characters} images={images} audio={audio} locked={verdict !== null} onAnswer={answer} />
          </Hints.Provider>
        </View>
        {/* La región viva existe siempre: el lector anuncia lo que entra en ella, no lo que se monta ya lleno. */}
        <View testID="feedback" accessibilityLiveRegion="polite" aria-live="polite" style={styles.feedback}>
          {verdict && <Feedback verdict={verdict} eu={answersInEu(current)} />}
        </View>
        {note && (
          <Card testID="cultural-note">
            <Text variant="label" color="textMuted">Nota cultural</Text>
            <Text>{note}</Text>
          </Card>
        )}
        {verdict && <Button testID="continue" label="Continuar" disabled={saving} onPress={next} />}
        <Report key={`report-${state.index}`} reported={isReported(progress.events, ref)} disabled={saving} onSend={report} />
      </ScrollView>
    </SafeAreaView>
  );
}

export function Feedback({ verdict, eu }: { verdict: Verdict; eu: boolean }) {
  const ok = verdict.kind !== "wrong";
  return (
    <>
      <Text testID="verdict" variant="heading" color={ok ? "success" : "danger"}>
        {verdict.kind === "correct" ? "¡Bien!" : verdict.kind === "typo" ? "Bien, con una errata" : "No es correcto"}
      </Text>
      {verdict.kind === "correct" && verdict.other && (
        <Text testID="other">{"Otra forma correcta: "}<Text eu={eu} variant="label">{verdict.other}</Text></Text>
      )}
      {verdict.kind === "typo" && <Text testID="typo">{"Se escribe "}<Text eu={eu} variant="label">{verdict.expected}</Text></Text>}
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
  summary: { flexGrow: 1, justifyContent: "center", padding: space.xl, gap: space.lg },
  miss: { gap: space.xs },
  stats: { gap: space.sm },
  top: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.xl, paddingTop: space.md },
  body: { padding: space.xl, gap: space.lg },
  exercise: { gap: space.md },
  feedback: { gap: space.sm },
});
