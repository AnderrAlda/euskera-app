// /tarjetas (P29): una ronda rápida de vocabulario. Cada tarjeta enseña la palabra con su ilustración y su audio de
// contexto y pide su significado. La ronda se fija al abrir; cada respuesta cuenta para el repaso espaciado como
// respuesta de práctica (fallar no cuesta vidas).
import type { Pack } from "@euskera/schema";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, Vibration, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SvgXml } from "react-native-svg";
import { stopAudio, useSentenceAudio } from "../audio/player";
import { usePinnedPack } from "../course/updates";
import { cardRound, learnedWords } from "../practice/words";
import { localDay } from "../progress/log";
import { useProgress } from "../progress/ProgressProvider";
import { loadSettings } from "../settings/settings";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";

const back = () => (router.canGoBack() ? router.back() : router.replace("/practica"));

export default function Tarjetas() {
  const pack = usePinnedPack();
  return pack ? <Round pack={pack} /> : null;
}

function Round({ pack }: { pack: Pack }) {
  const progress = useProgress();
  const audio = useSentenceAudio(pack);
  const [round] = useState(() => cardRound(learnedWords(pack, progress.srs, audio.has), pack.words, localDay(new Date())));
  const [index, setIndex] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const [right, setRight] = useState(0);
  const busy = useRef(false);
  const card = round[index];

  const example = card?.word.example;
  // Por tarjeta, no por frase: dos tarjetas seguidas pueden compartir la frase de contexto.
  useEffect(() => {
    if (example && loadSettings().sound) audio.play(example);
  }, [index, example, audio]);
  useEffect(() => stopAudio, []);

  if (round.length === 0 || !card) {
    const done = round.length > 0;
    return (
      <SafeAreaView style={styles.center}>
        <Text testID={done ? "cards-done" : "cards-empty"} variant="heading" accessibilityRole={done ? "header" : "alert"}>
          {done ? "¡Ronda terminada!" : "Haz una lección y aquí tendrás tus tarjetas."}
        </Text>
        {done && <Text testID="cards-score">{`${right} de ${round.length} bien`}</Text>}
        <Button testID="cards-back" variant={done ? "primary" : "secondary"} label="Volver" onPress={back} />
      </SafeAreaView>
    );
  }

  const answered = choice !== null;
  const pick = async (i: number) => {
    if (answered || busy.current) return;
    busy.current = true;
    const ok = i === card.correct;
    try {
      // Primero se guarda: si falla, la tarjeta sigue sin responder y se puede volver a tocar.
      await progress.record({ type: "answer", verdict: ok ? "correct" : "wrong", words: [card.word.lemma], tags: [], practice: true });
      setChoice(i);
      if (ok) setRight((n) => n + 1);
      else if (loadSettings().vibration) Vibration.vibrate(50);
    } catch {
      // Nada que deshacer.
    } finally {
      busy.current = false;
    }
  };
  const next = () => {
    setChoice(null);
    setIndex((i) => i + 1);
  };
  const svg = card.word.image ? pack.images?.[card.word.image] : undefined;

  return (
    <SafeAreaView style={styles.flex}>
      <View style={styles.screen}>
        <View style={styles.top}>
          <Text testID="cards-count" color="textMuted">{`Tarjeta ${index + 1} de ${round.length}`}</Text>
          <Button testID="cards-quit" variant="secondary" label="Salir" onPress={back} />
        </View>
        <View testID="review-card" style={styles.face}>
          {svg && (
            <View testID={`card-illustration-${card.word.image}`} aria-hidden>
              <SvgXml xml={svg} width={ILLUSTRATION} height={ILLUSTRATION} />
            </View>
          )}
          <Text testID="card-word" variant="title" eu>{card.word.lemma}</Text>
          {example && (
            <Button testID="card-listen" variant="secondary" label="Escuchar" accessibilityLabel={`Escuchar ${card.word.lemma} en una frase`} onPress={() => audio.play(example)} />
          )}
        </View>
        <Text color="textMuted" nativeID="card-question">¿Qué significa?</Text>
        <View accessibilityRole="radiogroup" aria-labelledby="card-question" style={styles.options}>
          {card.options.map((gloss, i) => (
            <Card key={gloss} testID={`card-option-${i}`} selected={choice === i} onPress={answered ? undefined : () => void pick(i)}>
              <Text>{gloss}</Text>
            </Card>
          ))}
        </View>
        {answered && (
          <View style={styles.feedback}>
            <Text testID="card-verdict" variant="heading" accessibilityRole="alert" color={choice === card.correct ? "success" : "danger"}>
              {choice === card.correct ? "¡Bien!" : `Era «${card.word.gloss}»`}
            </Text>
            <Button testID="card-next" label="Continuar" onPress={next} />
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const ILLUSTRATION = 128;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, justifyContent: "center", gap: space.lg, padding: space.xl },
  screen: { flex: 1, padding: space.xl, gap: space.md },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  face: { alignItems: "center", gap: space.md, paddingVertical: space.lg },
  options: { gap: space.md },
  feedback: { gap: space.md },
});
