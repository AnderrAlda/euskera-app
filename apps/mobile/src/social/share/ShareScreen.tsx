// /compartir?k=racha|hito|ano (P53): la imagen para compartir la racha, un hito o el resumen del año, con su texto
// en euskera y la traducción debajo, y el botón que abre la hoja de compartir (o descarga la imagen en la web).
import { yearSummary } from "@euskera/core";
import { useLocalSearchParams } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { usePack } from "../../course/updates";
import { useProgress } from "../../progress/ProgressProvider";
import { Button } from "../../ui/Button";
import { Text } from "../../ui/Text";
import { radius, space } from "../../ui/tokens";
import { SocialFrame } from "../FriendsScreen";
import { shareCard, type ShareSubject } from "./card";
import { sendCard, type SendResult } from "./send";

export type ShareKind = "racha" | "hito" | "ano";

const RESULT: Record<SendResult, string> = {
  opened: "Listo: elige dónde compartirla.",
  downloaded: "Imagen descargada: ya puedes subirla donde quieras.",
  cancelled: "No se ha compartido nada.",
  unavailable: "Este dispositivo no permite compartir imágenes.",
};

export function ShareScreen() {
  const { k } = useLocalSearchParams<{ k?: string }>();
  const p = useProgress();
  const pack = usePack();
  const subject = useMemo<ShareSubject>(() => {
    if (k === "ano") {
      const year = Number(p.today.slice(0, 4));
      return { kind: "year", summary: yearSummary(p.log, year, p.today), cast: pack?.characters.map((c) => c.name) ?? [] };
    }
    if (k === "hito" && p.milestone) return { kind: "milestone", days: p.milestone };
    return { kind: "streak", days: p.streak };
  }, [k, p.log, p.today, p.milestone, p.streak, pack]);
  const card = useMemo(() => shareCard(subject), [subject]);
  const drawn = useRef<unknown>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const share = async () => {
    setBusy(true);
    try {
      setStatus(RESULT[await sendCard(card, drawn.current)]);
    } catch {
      setStatus("No se ha podido crear la imagen. Inténtalo otra vez.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SocialFrame title={subject.kind === "year" ? "Tu año en euskera" : "Compartir"}>
      <View testID="share-image" style={styles.image} accessible accessibilityRole="image" accessibilityLabel={card.alt}>
        <SvgXml {...({ ref: drawn } as object)} xml={card.svg} width="100%" height="100%" />
      </View>
      <View testID="share-text" style={styles.text}>
        {[card.title, ...card.lines].map((l, i) => (
          <View key={i}>
            <Text eu variant={i === 0 ? "heading" : "body"}>{l.eu}</Text>
            <Text color="textMuted">{l.es}</Text>
          </View>
        ))}
      </View>
      <Button testID="share-send" label={busy ? "Preparando la imagen…" : "Compartir imagen"} onPress={share} disabled={busy} />
      {status && (
        <Text testID="share-status" accessibilityLiveRegion="polite">
          {status}
        </Text>
      )}
    </SocialFrame>
  );
}

const styles = StyleSheet.create({
  image: { width: "100%", maxWidth: 480, aspectRatio: 1, alignSelf: "center", borderRadius: radius.md, overflow: "hidden" },
  text: { gap: space.sm },
});
