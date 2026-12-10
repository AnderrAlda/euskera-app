// Onboarding (roadmap P21): bienvenida, motivo, meta diaria, nivel declarado y, al final, el recordatorio diario
// (P61), que se explica antes de pedir el permiso. Al terminar guarda las respuestas en el dispositivo y deja al
// usuario en el camino (o en la prueba de nivel si dijo que ya sabe algo); el camino ya no vuelve a mandarlo aquí.
import { router } from "expo-router";
import { useState } from "react";
import { AccessibilityInfo, Platform, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Mascota } from "../ui/Mascota";
import { ProgressBar } from "../ui/ProgressBar";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";
import { enableReminder } from "../notify/notifications";
import { REMINDER_TIMES, saveReminder } from "../notify/reminder";
import { saveAnswers, type Answers } from "./answers";
import { useStartFirstLesson } from "./firstLesson";

type Option<T> = { value: T; title: string; detail: string };
type Question<K extends keyof Answers> = { key: K; title: string; hint: string; options: Option<Answers[K]>[] };

const QUESTIONS = [
  {
    key: "reason",
    title: "¿Para qué quieres el euskera?",
    hint: "Así las frases se parecen a tu vida.",
    options: [
      { value: "trabajo", title: "Trabajo y oposiciones", detail: "Perfiles lingüísticos y exámenes que piden euskera." },
      { value: "familia", title: "Familia", detail: "Hijos que estudian en euskera, pareja o familia euskaldun." },
      { value: "vivir", title: "Vivir en Euskal Herria", detail: "Entender y participar en la vida del pueblo en euskera." },
      { value: "identidad", title: "Identidad y cultura", detail: "Recuperar una lengua que es de tu familia." },
    ],
  } satisfies Question<"reason">,
  {
    key: "minutes",
    title: "¿Cuánto tiempo al día?",
    hint: "Poco y a menudo funciona mejor que mucho de vez en cuando.",
    options: [
      { value: 5, title: "5 minutos", detail: "Lo que dura un café." },
      { value: 10, title: "10 minutos", detail: "Un trayecto en autobús." },
      { value: 15, title: "15 minutos", detail: "Con calma, sin prisa." },
    ],
  } satisfies Question<"minutes">,
  {
    key: "level",
    title: "¿Cuánto euskera sabes?",
    hint: "No hay respuesta mala: el curso se adapta.",
    options: [
      { value: "cero", title: "Empiezo de cero", detail: "Kaixo, agur y poco más." },
      { value: "algo", title: "Sé algo", detail: "Me defiendo con frases sencillas." },
      { value: "olvidado", title: "Lo aprendí y lo he olvidado", detail: "En la escuela o hace años. Ya irá volviendo." },
    ],
  } satisfies Question<"level">,
] as const;

/** Los motivos con su texto, también para cambiarlo después en la cuenta (P43). */
export const REASON_OPTIONS = QUESTIONS[0].options;

const REMINDER_STEP = QUESTIONS.length + 1;
const STEPS = QUESTIONS.length + 2; // la bienvenida, una pantalla por pregunta y el recordatorio
const REMINDER_TITLE = "¿Te avisamos cada día?";

type TimeId = (typeof REMINDER_TIMES)[number]["id"];

export function OnboardingScreen() {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Partial<Answers>>({});
  const [time, setTime] = useState<TimeId>();
  const startFirstLesson = useStartFirstLesson();
  const question = step > 0 && step < REMINDER_STEP ? QUESTIONS[step - 1] : null;

  // Los pasos no son rutas: el cambio se anuncia con la región viva del título (web y Android) y, en iOS,
  // que no tiene regiones vivas, con un anuncio explícito.
  const go = (to: number) => {
    setStep(to);
    if (Platform.OS === "ios")
      AccessibilityInfo.announceForAccessibility(`Paso ${to + 1} de ${STEPS}. ${title(to)}`);
  };

  // Con hora, se pide el permiso tras la explicación (el diálogo del sistema sale ya sobre la
  // primera lección, antes de su primer ejercicio); sin ella,
  // no se pide nada.
  const finish = (withReminder: boolean) => {
    saveAnswers(answers as Answers); // el último paso solo se alcanza con todo respondido
    const chosen = REMINDER_TIMES.find((t) => t.id === time);
    if (withReminder && chosen) void enableReminder(chosen.time);
    else saveReminder(null);
    // A quien ya sabe algo se le ofrece la prueba de nivel (P22) antes de su primera lección (P23).
    if (answers.level === "cero") startFirstLesson();
    else router.replace("/nivel");
  };

  const next = () => (step < REMINDER_STEP ? go(step + 1) : finish(true));

  return (
    <SafeAreaView style={styles.flex}>
      <ScrollView contentContainerStyle={styles.screen}>
        <ProgressBar value={(step + 1) / STEPS} accessibilityLabel={`Paso ${step + 1} de ${STEPS}`} />
        {question ? (
          <View testID={`onboarding-${question.key}`} style={styles.body}>
            <View aria-live="polite" accessibilityLiveRegion="polite">
              <Text variant="title" accessibilityRole="header">{question.title}</Text>
            </View>
            <Text color="textMuted">{question.hint}</Text>
            <View role="radiogroup" aria-label={question.title} style={styles.options}>
              {question.options.map((o: Option<Answers[keyof Answers]>) => (
                <Card
                  key={o.value}
                  testID={`option-${o.value}`}
                  selected={answers[question.key] === o.value}
                  onPress={() => setAnswers({ ...answers, [question.key]: o.value })}
                >
                  <Text variant="label">{o.title}</Text>
                  <Text variant="caption" color="textMuted">{o.detail}</Text>
                </Card>
              ))}
            </View>
          </View>
        ) : step === REMINDER_STEP ? (
          <View testID="onboarding-reminder" style={styles.body}>
            <View aria-live="polite" accessibilityLiveRegion="polite">
              <Text variant="title" accessibilityRole="header">{REMINDER_TITLE}</Text>
            </View>
            <Text color="textMuted">
              Un solo aviso al día, a la hora que elijas, para que el euskera encuentre su hueco. Nada de spam ni de
              sermones, y lo puedes quitar desde los ajustes del teléfono.
            </Text>
            <View role="radiogroup" aria-label="Hora del recordatorio" style={styles.options}>
              {REMINDER_TIMES.map((t) => (
                <Card key={t.id} testID={`option-${t.id}`} selected={time === t.id} onPress={() => setTime(t.id)}>
                  <Text variant="label">{t.title}</Text>
                  <Text variant="caption" color="textMuted">{t.detail}</Text>
                </Card>
              ))}
            </View>
          </View>
        ) : (
          <View testID="onboarding-welcome" style={styles.body}>
            <Mascota />
            <Text variant="title" eu accessibilityRole="header" style={styles.center}>Kaixo!</Text>
            <Text style={styles.center}>
              Aprende euskera en ratos cortos, con frases de la vida de aquí: el bar, el monte, la cuadrilla y el mercado.
            </Text>
          </View>
        )}
        <View style={styles.actions}>
          <Button
            testID="next"
            label={step === 0 ? "Empezar" : step === REMINDER_STEP ? "Activar el recordatorio" : "Continuar"}
            disabled={question ? answers[question.key] === undefined : step === REMINDER_STEP && time === undefined}
            onPress={next}
          />
          {step === REMINDER_STEP && (
            <Button testID="skip" label="Ahora no" variant="secondary" onPress={() => finish(false)} />
          )}
          {step > 0 && <Button testID="back" label="Atrás" variant="secondary" onPress={() => go(step - 1)} />}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const title = (step: number) =>
  step === 0 ? "Kaixo!" : step === REMINDER_STEP ? REMINDER_TITLE : QUESTIONS[step - 1].title;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flexGrow: 1, padding: space.xl, gap: space.xl },
  body: { flex: 1, gap: space.md },
  options: { gap: space.md, marginTop: space.md },
  actions: { gap: space.md },
  center: { textAlign: "center" },
});
