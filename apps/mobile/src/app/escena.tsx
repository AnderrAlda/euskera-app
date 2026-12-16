// /escena?s=<id> (P58): mundo explorable. Un lugar vasco con varios personajes; hablas con cada uno (una conversación
// guiada, `Chat`) y la misión se va cumpliendo según a qué punto de cada charla llegas. Es práctica libre, como las
// conversaciones: no registra eventos, y lo cumplido dura lo que dura la visita a la escena.
import type { Conversation, Pack, WorldScene } from "@euskera/schema";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SvgXml } from "react-native-svg";
import { usePinnedPack } from "../course/updates";
import { Chat } from "../extra/dialogue/Chat";
import type { Talk } from "../extra/dialogue/dialogue";
import { mission, reachedIn } from "../extra/scenes/scene";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";

const back = () => (router.canGoBack() ? router.back() : router.replace("/practica"));

export default function Escena() {
  const { s } = useLocalSearchParams<{ s?: string }>();
  const pack = usePinnedPack();
  const scene = pack?.scenes.find((x) => x.id === s);
  if (!pack) return null;
  if (!scene) {
    return (
      <SafeAreaView style={styles.center}>
        <Text testID="scene-missing" variant="heading" accessibilityRole="alert">Esta escena no existe.</Text>
        <Button testID="scene-back" variant="secondary" label="Volver" onPress={back} />
      </SafeAreaView>
    );
  }
  return <Place key={`${pack.version}/${scene.id}`} pack={pack} scene={scene} />;
}

function Place({ pack, scene }: { pack: Pack; scene: WorldScene }) {
  const [reached, setReached] = useState<ReadonlySet<string>>(() => new Set());
  const [talking, setTalking] = useState<string | null>(null);
  const name = (id: string) => pack.characters.find((c) => c.id === id)?.name ?? "";
  const conv = (id: string) => pack.conversations.find((c) => c.id === id);
  const hotspot = scene.hotspots.find((h) => h.id === talking);
  const talk = hotspot && conv(hotspot.conversation);
  if (talk) return <SceneChat key={hotspot.id} pack={pack} conv={talk} onLeave={() => setTalking(null)} onReach={setReached} />;

  const state = mission(scene, reached);
  const svg = pack.images?.[scene.background];
  return (
    <SafeAreaView style={styles.flex}>
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.top}>
          <Text variant="title" accessibilityRole="header" style={styles.place}>{scene.place}</Text>
          <Button testID="scene-quit" variant="secondary" label="Salir" onPress={back} />
        </View>
        {svg && (
          <View accessible={false} importantForAccessibility="no-hide-descendants" aria-hidden style={styles.picture}>
            <SvgXml xml={svg} width="100%" height="100%" />
          </View>
        )}
        <Card testID="scene-mission">
          <View style={styles.list}>
            <Text variant="heading" accessibilityRole="header">Misión</Text>
            {state.goals.map((g, i) => (
              <Text key={i} testID={`scene-goal-${i}`} accessibilityRole="text" accessibilityLabel={`${g.goal}: ${g.done ? "hecho" : "pendiente"}`} color={g.done ? "text" : "textMuted"}>
                {`${g.done ? "✓" : "○"}  ${g.goal}`}
              </Text>
            ))}
            <View aria-live="polite" accessibilityLiveRegion="polite">
              {state.done && <Text testID="scene-done" variant="heading">¡Misión cumplida!</Text>}
            </View>
          </View>
        </Card>
        <Text color="textMuted">Habla con la gente del lugar. Contesta en euskera, escribiendo o en voz alta.</Text>
        {scene.hotspots.map((h) => (
          <Card key={h.id} testID={`scene-spot-${h.id}`}>
            <View style={styles.list}>
              <Text variant="heading">{name(h.character)}</Text>
              <Text color="textMuted">{conv(h.conversation)?.title ?? ""}</Text>
              <Button testID={`scene-talk-${h.id}`} label={`Hablar con ${name(h.character)}`} onPress={() => setTalking(h.id)} />
            </View>
          </Card>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

/** La charla con un personaje de la escena: cada nodo al que se llega queda apuntado para la misión. */
function SceneChat({ pack, conv, onLeave, onReach }: {
  pack: Pack; conv: Conversation; onLeave: () => void;
  onReach: (update: (reached: ReadonlySet<string>) => ReadonlySet<string>) => void;
}) {
  const onTalk = useCallback(
    (t: Talk) => onReach((prev) => {
      const fresh = reachedIn(conv, t).filter((k) => !prev.has(k));
      return fresh.length ? new Set([...prev, ...fresh]) : prev;
    }),
    [conv, onReach],
  );
  return <Chat pack={pack} conv={conv} onLeave={onLeave} onTalk={onTalk} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, justifyContent: "center", gap: space.lg, padding: space.xl },
  // Con letra grande, «Salir» baja a la línea siguiente en vez de salirse de la pantalla.
  top: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.md },
  place: { flexGrow: 1, flexBasis: 200 },
  body: { padding: space.xl, gap: space.lg },
  picture: { width: "100%", aspectRatio: 1, maxHeight: 320, alignSelf: "center" },
  list: { gap: space.sm },
});
