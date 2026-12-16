// /conversacion?c=<id> (P57): conversación guiada con un personaje. Él dice su frase (con audio) y tú contestas en
// euskera, escribiendo o hablando; según lo que digas, la conversación sigue por una rama u otra. Es práctica libre:
// no registra eventos ni cuesta vidas.
import { grade, gradeSpeech, shown, type Verdict } from "@euskera/core";
import type { Conversation, Pack, Sentence } from "@euskera/schema";
import { router, useLocalSearchParams } from "expo-router";
import { type ComponentRef, useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, TextInput, Vibration, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { stopAudio, useSentenceAudio } from "../audio/player";
import { usePinnedPack } from "../course/updates";
import { matchReply, openTalk, repliesAt, reply, type Talk } from "../extra/dialogue/dialogue";
import { loadSettings, skillsOff } from "../settings/settings";
import { recognizer } from "../speech/recognizer";
import { useSpeech } from "../speech/useSpeech";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { useTheme } from "../ui/theme";
import { fontFamily, radius, space, type } from "../ui/tokens";

const back = () => (router.canGoBack() ? router.back() : router.replace("/practica"));

export default function Conversacion() {
  const { c } = useLocalSearchParams<{ c?: string }>();
  const pack = usePinnedPack();
  const conv = pack?.conversations.find((x) => x.id === c);
  if (!pack) return null;
  if (!conv) {
    return (
      <SafeAreaView style={styles.center}>
        <Text testID="talk-missing" variant="heading" accessibilityRole="alert">Esta conversación no existe.</Text>
        <Button testID="talk-back" variant="secondary" label="Volver" onPress={back} />
      </SafeAreaView>
    );
  }
  return <Chat key={`${pack.version}/${conv.id}`} pack={pack} conv={conv} />;
}

function Chat({ pack, conv }: { pack: Pack; conv: Conversation }) {
  const { colors } = useTheme();
  const audio = useSentenceAudio(pack);
  const sentences = useMemo(() => new Map(pack.sentences.map((s) => [s.id as string, s])), [pack]);
  const name = pack.characters.find((x) => x.id === conv.character)?.name ?? "";
  const [talk, setTalk] = useState<Talk>(() => openTalk(conv, sentences));
  const [text, setText] = useState("");
  const [missed, setMissed] = useState(false);
  // Hablar solo si hay motor de voz y el usuario no ha desactivado los ejercicios de habla.
  const [canSpeak] = useState(() => recognizer() !== null && !skillsOff(loadSettings(), Date.now()).speaking);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  const replies = repliesAt(conv, talk);
  const last = talk.turns.at(-1);
  // Lo que dice el personaje suena al aparecer (salvo con el sonido quitado).
  useEffect(() => {
    if (last?.who === "them" && loadSettings().sound) audio.play(last.sentence.id);
  }, [last, audio]);
  useEffect(() => stopAudio, []);

  const answer = (said: string, grader: (s: Sentence, a: string) => Verdict) => {
    const hit = matchReply(replies, sentences, said, grader);
    if (!hit) {
      setMissed(true);
      if (loadSettings().vibration) Vibration.vibrate(50);
      return;
    }
    setMissed(false);
    setText("");
    // El índice vale para el nodo en el que se respondió: si llegan dos respuestas antes de re-renderizar, la segunda no avanza otro nodo.
    const at = talk.at;
    setTalk((t) => (t.at === at ? reply(conv, t, hit.index, sentences) : t));
  };
  const send = () => text.trim() && answer(text, (s, a) => grade(s, "eu", a));

  return (
    <SafeAreaView style={styles.flex}>
      <View style={styles.top}>
        <Text variant="heading" accessibilityRole="header" style={styles.flex}>{conv.title}</Text>
        <Button testID="talk-quit" variant="secondary" label="Salir" onPress={back} />
      </View>
      <ScrollView ref={scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" onContentSizeChange={() => scroll.current?.scrollToEnd()}>
        {/* Una sola región viva para toda la charla: el lector anuncia cada turno nuevo. `key` por índice: los turnos solo se añaden al final. */}
        <View style={styles.turns} accessibilityLiveRegion="polite" aria-live="polite">
          {talk.turns.map((turn, i) => (
            <Card key={i} testID={`talk-turn-${i}`}>
              <View style={[styles.turn, turn.who === "me" && styles.mine]}>
                <Text variant="label" color="textMuted">{turn.who === "them" ? name : "Tú"}</Text>
                <Text eu>{turn.sentence.eu}</Text>
                {turn.who === "them" && audio.has(turn.sentence.id) && (
                  <Button testID={`talk-listen-${i}`} variant="secondary" label="Escuchar" accessibilityLabel={`Escuchar «${turn.sentence.eu}»`} onPress={() => audio.play(turn.sentence.id)} />
                )}
                {turn.feedback && <Text testID={`talk-feedback-${i}`} color="textMuted">{turn.feedback}</Text>}
              </View>
            </Card>
          ))}
        </View>
        {talk.at === null ? (
          <View style={styles.answer}>
            <Text testID="talk-done" variant="title" accessibilityRole="header">¡Conversación terminada!</Text>
            <Button testID="talk-again" variant="secondary" label="Empezar otra vez" onPress={() => setTalk(openTalk(conv, sentences))} />
            <Button testID="talk-back" label="Volver" onPress={back} />
          </View>
        ) : (
          <View style={styles.answer}>
            <Text variant="label" color="textMuted">Contesta en euskera. Puedes decir:</Text>
            {replies.map((r, i) => {
              const s = sentences.get(r.sentence);
              return s ? (
                <Text key={i} testID={`talk-hint-${i}`}>
                  {shown(s.es[0])}
                  {missed && <Text eu color="textMuted">{`  (${s.eu})`}</Text>}
                </Text>
              ) : null;
            })}
            <View aria-live="polite" accessibilityLiveRegion="polite">
              {missed && <Text testID="talk-missed" color="textMuted">{`${name} no te ha entendido. Prueba con una de las respuestas de arriba.`}</Text>}
            </View>
            <TextInput
              testID="talk-input"
              accessibilityLabel="Tu respuesta en euskera"
              {...({ lang: "eu" } as object)}
              value={text}
              onChangeText={setText}
              autoCapitalize="sentences"
              autoCorrect={false}
              submitBehavior="submit"
              onSubmitEditing={send}
              placeholder="Escribe aquí"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, type.body, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
            />
            <Button testID="talk-send" label="Responder" disabled={!text.trim()} onPress={send} />
            {canSpeak && <Microphone onTranscript={(t) => answer(t, gradeSpeech)} />}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Microphone({ onTranscript }: { onTranscript: (transcript: string) => void }) {
  const { state, start, stop } = useSpeech(onTranscript);
  return (
    <View style={styles.answer} aria-live="polite">
      {state.kind === "error" && <Text color="textMuted">{state.message}</Text>}
      {state.kind === "listening" && <Text color="textMuted">Escuchando…</Text>}
      {state.kind === "recording" ? (
        <Button testID="talk-stop" label="Parar" onPress={() => void stop()} />
      ) : (
        <Button testID="talk-speak" variant="secondary" label="Hablar" accessibilityLabel="Hablar: graba tu respuesta, hasta 5 segundos" disabled={state.kind === "listening"} onPress={() => void start()} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, justifyContent: "center", gap: space.lg, padding: space.xl },
  top: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.xl, paddingTop: space.md },
  body: { padding: space.xl, gap: space.md },
  turns: { gap: space.md },
  turn: { gap: space.xs },
  mine: { alignItems: "flex-end" },
  answer: { gap: space.sm },
  input: { minHeight: 56, borderWidth: 2, borderRadius: radius.md, padding: space.lg, fontFamily },
});
