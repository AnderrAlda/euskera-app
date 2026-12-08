// Onboarding (roadmap P21): bienvenida, motivo, meta diaria y nivel declarado. Al terminar guarda las
// respuestas en el dispositivo y deja al usuario en el camino; el camino ya no vuelve a mandarlo aquí.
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
import { saveAnswers, type Answers } from "./answers";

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

const STEPS = QUESTIONS.length + 1; // la bienvenida y una pantalla por pregunta

export function OnboardingScreen() {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Partial<Answers>>({});
  const question = step > 0 ? QUESTIONS[step - 1] : null;

  // Los pasos no son rutas: el cambio se anuncia con la región viva del título (web y Android) y, en iOS,
  // que no tiene regiones vivas, con un anuncio explícito.
  const go = (to: number) => {
    setStep(to);
    if (Platform.OS === "ios")
      AccessibilityInfo.announceForAccessibility(`Paso ${to + 1} de ${STEPS}. ${to > 0 ? QUESTIONS[to - 1].title : "Kaixo!"}`);
  };

  const next = () => {
    if (step < QUESTIONS.length) return go(step + 1);
    saveAnswers(answers as Answers); // el último paso solo se puede confirmar con todo respondido
    router.replace("/");
  };

  return (
    <SafeAreaView style={styles.flex}>
      <ScrollView contentContainerStyle={styles.screen}>
        <ProgressBar value={(step + 1) / STEPS} accessibilityLabel={`Paso ${step + 1} de ${STEPS}`} />
        {question ? (
          <View testID={`onboarding-${question.key}`} style={styles.body}>
            <View aria-live="polite">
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
            label={step === 0 ? "Empezar" : step === QUESTIONS.length ? "Ir al camino" : "Continuar"}
            disabled={question !== null && answers[question.key] === undefined}
            onPress={next}
          />
          {step > 0 && <Button testID="back" label="Atrás" variant="secondary" onPress={() => go(step - 1)} />}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flexGrow: 1, padding: space.xl, gap: space.xl },
  body: { flex: 1, gap: space.md },
  options: { gap: space.md, marginTop: space.md },
  actions: { gap: space.md },
  center: { textAlign: "center" },
});
