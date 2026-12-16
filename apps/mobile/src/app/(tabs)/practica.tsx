// La pestaña de práctica (P27, P28, P29, P30, P55, P56, P57, P59): cada sesión enseña cuántas preguntas tiene hoy y la abre. La de errores enseña
// además los fallos agrupados por gramática; los módulos de gramática van en su propia sección.
import { mistakesByTag } from "@euskera/core";
import type { AudioEpisode, Conversation, ExamSet, Pack, Story } from "@euskera/schema";
import { router } from "expo-router";
import { useMemo } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { GRAMMAR } from "../../course/guide";
import { usePack } from "../../course/updates";
import { NOT_A_CERTIFICATE } from "../../extra/exam/exam";
import { shelves } from "../../extra/stories/story";
import { MODES, MODULES, PRACTICE, practiceFor, type PracticeKey } from "../../practice/session";
import { startRace } from "../../practice/race";
import { cardRound, learnedWords } from "../../practice/words";
import { localDay } from "../../progress/log";
import { useProgress } from "../../progress/ProgressProvider";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { nombres } from "../../ui/nombres";
import { Text } from "../../ui/Text";
import { space } from "../../ui/tokens";

const fallos = (n: number) => `${n} ${n === 1 ? "fallo" : "fallos"}`;
const palabras = (n: number) => `${n} ${n === 1 ? "palabra" : "palabras"}`;

export default function Practica() {
  const { srs, events } = useProgress();
  const pack = usePack();
  const sizes = useMemo(
    () => new Map([...MODES, ...MODULES].map((key) => [key, pack ? practiceFor(pack, { srs, events }, key).length : 0])),
    [pack, srs, events],
  );
  const mistakes = useMemo(() => mistakesByTag(events), [events]);
  // Para contar basta con saber qué palabras hay: el audio de contexto no cambia cuáles entran.
  const learned = useMemo(() => (pack ? learnedWords(pack, srs, () => false) : []), [pack, srs]);
  const library = useMemo(() => (pack ? shelves(pack) : { stories: [], advanced: [] }), [pack]);
  const raceReady = useMemo(() => startRace(learned, "") !== null, [learned]);
  const cards = useMemo(() => (pack ? cardRound(learned, pack.words, localDay(new Date())).length : 0), [pack, learned]);

  const card = (key: PracticeKey) => {
    const size = sizes.get(key) ?? 0;
    const { title, detail, empty } = PRACTICE[key];
    return (
      <Card key={key} testID={`practice-${key}`}>
        <View style={styles.card}>
          <Text variant="heading" accessibilityRole="header">{title}</Text>
          <Text color="textMuted">{detail}</Text>
          {key === "errors" && mistakes.length > 0 && (
            <View testID="mistake-groups" style={styles.groups}>
              {mistakes.map(({ tag, count }) => (
                <Text key={tag} testID={`mistakes-${tag}`}>{`${GRAMMAR[tag]} · ${fallos(count)}`}</Text>
              ))}
            </View>
          )}
          {size > 0 ? (
            <Button
              testID={`start-${key}`}
              label={`Empezar · ${size} ${size === 1 ? "pregunta" : "preguntas"}`}
              accessibilityLabel={`Empezar ${title} · ${size} ${size === 1 ? "pregunta" : "preguntas"}`}
              onPress={() => router.push(`/practica/${key}`)}
            />
          ) : (
            <Text testID={`empty-${key}`}>{empty}</Text>
          )}
        </View>
      </Card>
    );
  };

  return (
    <SafeAreaView style={styles.flex} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.screen}>
        <Text variant="title" accessibilityRole="header">Práctica</Text>
        {MODES.map(card)}
        <Text variant="title" accessibilityRole="header">Vocabulario</Text>
        <Card testID="practice-words">
          <View style={styles.card}>
            <Text variant="heading" accessibilityRole="header">Tus palabras</Text>
            <Text color="textMuted">Cada palabra que has aprendido, con su audio, sus formas más usadas y lo bien que la recuerdas.</Text>
            {learned.length > 0 ? (
              <Button testID="open-words" variant="secondary" label={`Ver lista · ${palabras(learned.length)}`} onPress={() => router.push("/palabras")} />
            ) : (
              <Text testID="empty-words">Haz una lección y aquí verás las palabras que aprendes.</Text>
            )}
          </View>
        </Card>
        <Card testID="practice-cards">
          <View style={styles.card}>
            <Text variant="heading" accessibilityRole="header">Tarjetas de repaso</Text>
            <Text color="textMuted">Una ronda rápida: ves la palabra, la oyes en una frase y eliges qué significa.</Text>
            {cards > 0 ? (
              <Button testID="start-cards" label={`Empezar · ${cards} ${cards === 1 ? "tarjeta" : "tarjetas"}`} onPress={() => router.push("/tarjetas")} />
            ) : (
              <Text testID="empty-cards">Haz una lección y aquí tendrás tus tarjetas.</Text>
            )}
          </View>
        </Card>
        <Card testID="practice-race">
          <View style={styles.card}>
            <Text variant="heading" accessibilityRole="header">{nombres.reto}</Text>
            <Text color="textMuted">Reto contrarreloj: empareja todas las palabras que puedas en un minuto. Emparejar mal quita dos segundos.</Text>
            {raceReady ? (
              <Button testID="start-race" label={`Empezar ${nombres.reto}`} onPress={() => router.push("/lasterketa")} />
            ) : (
              <Text testID="empty-race">Haz una lección y aquí tendrás tu reto.</Text>
            )}
          </View>
        </Card>
        <StoryShelf title="Historias" detail="Relatos cortos con la cuadrilla y preguntas para ver si los has entendido." stories={library.stories} />
        <StoryShelf title="Historias avanzadas" detail="Relatos más largos para B1 y B2." stories={library.advanced} />
        <EpisodeShelf episodes={pack?.episodes ?? []} />
        <ConversationShelf conversations={pack?.conversations ?? []} />
        <SceneShelf pack={pack} />
        <ExamShelf exams={pack?.exams ?? []} />
        <Text variant="title" accessibilityRole="header">Gramática</Text>
        {MODULES.map(card)}
      </ScrollView>
    </SafeAreaView>
  );
}

/** Un estante de historias; sin historias no se enseña (las avanzadas llegan con B1). */
function StoryShelf({ title, detail, stories }: { title: string; detail: string; stories: Story[] }) {
  if (stories.length === 0) return null;
  return (
    <>
      <Text variant="title" accessibilityRole="header">{title}</Text>
      <Text color="textMuted">{detail}</Text>
      {stories.map((s) => (
        <Card key={s.id} testID={`story-${s.id}`}>
          <View style={styles.card}>
            <Text variant="heading" accessibilityRole="header">{s.title}</Text>
            <Text color="textMuted">{s.cefr}</Text>
            <Button testID={`open-story-${s.id}`} label="Leer" accessibilityLabel={`Leer ${s.title}`} onPress={() => router.push(`/historia?h=${s.id}`)} />
          </View>
        </Card>
      ))}
    </>
  );
}

/** Preparación de examen: simulacros con la estructura de las pruebas de perfil lingüístico. */
function ExamShelf({ exams }: { exams: ExamSet[] }) {
  if (exams.length === 0) return null;
  return (
    <>
      <Text variant="title" accessibilityRole="header">Preparación de examen</Text>
      <Text color="textMuted">{`Simulacros con las partes de las pruebas de perfil lingüístico. ${NOT_A_CERTIFICATE}`}</Text>
      {exams.map((x) => (
        <Card key={x.id} testID={`exam-${x.id}`}>
          <View style={styles.card}>
            <Text variant="heading" accessibilityRole="header">{x.title}</Text>
            <Text color="textMuted">{`${x.target} · ${x.sections.length} partes`}</Text>
            <Button testID={`open-exam-${x.id}`} label="Hacer el simulacro" accessibilityLabel={`Hacer el ${x.title}`} onPress={() => router.push(`/examen?e=${x.id}`)} />
          </View>
        </Card>
      ))}
    </>
  );
}

/** El programa de audio: episodios de radio del barrio para escuchar, con preguntas al final. */
function EpisodeShelf({ episodes }: { episodes: AudioEpisode[] }) {
  if (episodes.length === 0) return null;
  return (
    <>
      <Text variant="title" accessibilityRole="header">Programa de audio</Text>
      <Text color="textMuted">La radio del barrio en episodios cortos. Escucha y responde al final.</Text>
      {episodes.map((e) => (
        <Card key={e.id} testID={`episode-${e.id}`}>
          <View style={styles.card}>
            <Text variant="heading" accessibilityRole="header">{e.title}</Text>
            <Text color="textMuted">{`${e.cefr} · ${e.segments.length} partes`}</Text>
            <Button testID={`open-episode-${e.id}`} label="Escuchar" accessibilityLabel={`Escuchar ${e.title}`} onPress={() => router.push(`/episodio?e=${e.id}`)} />
          </View>
        </Card>
      ))}
    </>
  );
}

/** Mundo explorable: lugares con varios personajes y una misión que se cumple hablando con ellos. */
function SceneShelf({ pack }: { pack: Pack | undefined }) {
  if (!pack?.scenes.length) return null;
  return (
    <>
      <Text variant="title" accessibilityRole="header">Lugares</Text>
      <Text color="textMuted">Pasea por un lugar, habla con la gente y cumple una misión en euskera.</Text>
      {pack.scenes.map((s) => (
        <Card key={s.id} testID={`scene-${s.id}`}>
          <View style={styles.card}>
            <Text variant="heading" accessibilityRole="header">{s.place}</Text>
            <Text color="textMuted">{`Misión: ${s.mission.length} objetivos`}</Text>
            <Button testID={`open-scene-${s.id}`} label="Entrar" accessibilityLabel={`Entrar en ${s.place}`} onPress={() => router.push(`/escena?s=${s.id}`)} />
          </View>
        </Card>
      ))}
    </>
  );
}

/** Conversaciones guiadas: contestas a un personaje escribiendo o hablando, y la charla sigue según lo que digas. */
function ConversationShelf({ conversations }: { conversations: Conversation[] }) {
  if (conversations.length === 0) return null;
  return (
    <>
      <Text variant="title" accessibilityRole="header">Conversaciones</Text>
      <Text color="textMuted">Habla con la cuadrilla: contesta en euskera, escribiendo o en voz alta, y la conversación sigue según lo que digas.</Text>
      {conversations.map((c) => (
        <Card key={c.id} testID={`conversation-${c.id}`}>
          <View style={styles.card}>
            <Text variant="heading" accessibilityRole="header">{c.title}</Text>
            <Text color="textMuted">{c.cefr}</Text>
            <Button testID={`open-conversation-${c.id}`} label="Hablar" accessibilityLabel={`Empezar la conversación ${c.title}`} onPress={() => router.push(`/conversacion?c=${c.id}`)} />
          </View>
        </Card>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { padding: space.xl, gap: space.lg },
  card: { gap: space.sm },
  groups: { gap: space.xs },
});
