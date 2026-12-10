// Felicitar a los amigos (roadmap P50): mandar un gesto por un logro de alguien a quien sigues, y ver los que recibes.
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { supabase } from "../account/client";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { gestos } from "../ui/nombres";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";
import { cheer, receivedCheers, sentCheers, type ReceivedCheer } from "./api";
import { GESTURES, nextOccasion, occasionLabel, type Gesture } from "./cheers";
import type { PublicProfile } from "./profile";
import { profileName } from "./ProfileCard";

const gestureText = (g: Gesture) => `${gestos[g].emoji} ${gestos[g].nombre}`;

/** Los logros que `me` ya ha felicitado y mandar uno nuevo. null mientras carga. */
export function useSentCheers(me: string) {
  const [sent, setSent] = useState<Map<string, Set<string>> | null>(null);
  const [last, setLast] = useState<Record<string, { gesture: Gesture; occasion: string }>>({});
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const sb = supabase();
    if (sb) sentCheers(sb, me).then(setSent, () => setSent(new Map()));
  }, [me]);
  const send = async (to: string, gesture: Gesture, occasion: string) => {
    const sb = supabase();
    if (!sb) return;
    setError(null);
    try {
      await cheer(sb, to, gesture, occasion);
      setSent((s) => new Map(s).set(to, new Set(s?.get(to)).add(occasion)));
      setLast((l) => ({ ...l, [to]: { gesture, occasion } }));
    } catch {
      setError(to);
    }
  };
  return { sent, last, error, send };
}

export function CheerFriend({ p, c }: { p: PublicProfile; c: ReturnType<typeof useSentCheers> }) {
  if (!c.sent) return null;
  const name = profileName(p);
  const done = c.last[p.id];
  const occasion = nextOccasion(p, c.sent.get(p.id) ?? new Set());
  return (
    <View style={styles.list}>
      {done && (
        <Text testID={`cheered-${p.id}`} color="success" aria-live="polite">
          {`Has felicitado a ${name} por ${occasionLabel(done.occasion)}: `}
          <Text eu color="success">{gestureText(done.gesture)}</Text>
        </Text>
      )}
      {occasion && (
        <>
          <Text testID={`occasion-${p.id}`}>{`${name} ha conseguido ${occasionLabel(occasion)}. Felicítale:`}</Text>
          <View style={styles.row}>
            {GESTURES.map((g) => (
              <Button
                key={g}
                testID={`cheer-${p.id}-${g}`}
                eu
                label={gestureText(g)}
                accessibilityLabel={`${gestos[g].nombre}, a ${name}`}
                variant="secondary"
                onPress={() => c.send(p.id, g, occasion)}
              />
            ))}
          </View>
        </>
      )}
      {c.error === p.id && <Text color="danger" accessibilityRole="alert">No se ha podido mandar. Inténtalo de nuevo.</Text>}
    </View>
  );
}

/** Las felicitaciones que te han mandado. Nada si no hay ninguna. */
export function ReceivedCheers({ me }: { me: string }) {
  const [list, setList] = useState<ReceivedCheer[]>([]);
  useEffect(() => {
    const sb = supabase();
    if (sb) receivedCheers(sb, me).then(setList, () => {});
  }, [me]);
  if (list.length === 0) return null;
  return (
    <Card testID="cheers-received">
      <View style={styles.list}>
        <Text variant="heading" accessibilityRole="header">Te felicitan</Text>
        {list.map((r, i) => (
          <Text key={`${r.sender?.id}-${r.occasion}`} testID={`cheer-received-${i}`}>
            {`${r.sender?.display_name ?? "Alguien"} te dice `}
            <Text eu>{gestureText(r.gesture)}</Text>
            {` por ${occasionLabel(r.occasion, "tu")}.`}
          </Text>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.sm },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
