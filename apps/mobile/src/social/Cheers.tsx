// Felicitar a los amigos (roadmap P50): mandar un gesto por un logro de alguien a quien sigues, y ver los que recibes.
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { supabase } from "../account/client";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { gestos } from "../ui/nombres";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";
import { cheer, dismissCheer, receivedCheers, sentCheers, type ReceivedCheer } from "./api";
import { GESTURES, nextOccasion, occasionLabel, type Gesture } from "./cheers";
import type { PublicProfile } from "./profile";
import { profileName } from "./ProfileCard";

const gestureText = (g: Gesture) => `${gestos[g].emoji} ${gestos[g].nombre}`;

/** Los logros que `me` ya ha felicitado y mandar uno nuevo. `sent` es null mientras carga o si no se ha podido cargar. */
export function useSentCheers(me: string) {
  const [sent, setSent] = useState<Map<string, Set<string>> | null>(null);
  const [last, setLast] = useState<Record<string, { gesture: Gesture; occasion: string }>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ to: string; text: string } | null>(null);
  useEffect(() => {
    const sb = supabase();
    if (sb) sentCheers(sb, me).then(setSent, () => {});
  }, [me]);
  const mark = (to: string, occasion: string) => setSent((s) => new Map(s).set(to, new Set(s?.get(to)).add(occasion)));
  const send = async (to: string, gesture: Gesture, occasion: string) => {
    const sb = supabase();
    if (!sb || busy) return;
    setBusy(to);
    setError(null);
    try {
      await cheer(sb, to, gesture, occasion);
      mark(to, occasion);
      setLast((l) => ({ ...l, [to]: { gesture, occasion } }));
    } catch (e) {
      // 42501: el logro ya no está en su perfil (o ya no le sigues). Se salta para no quedarse atascado en él.
      const gone = (e as { code?: string }).code === "42501";
      if (gone) mark(to, occasion);
      setError({ to, text: gone ? "Ese logro ya no está en su perfil." : "No se ha podido mandar. Inténtalo de nuevo." });
    } finally {
      setBusy(null);
    }
  };
  return { sent, last, busy, error, send };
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
                disabled={c.busy !== null}
                onPress={() => c.send(p.id, g, occasion)}
              />
            ))}
          </View>
        </>
      )}
      {c.error?.to === p.id && <Text color="danger" accessibilityRole="alert">{c.error.text}</Text>}
    </View>
  );
}

/** Las felicitaciones que te han mandado. Nada si no hay ninguna. */
export function ReceivedCheers({ me }: { me: string }) {
  const [list, setList] = useState<ReceivedCheer[]>([]);
  const [error, setError] = useState(false);
  const dismiss = async (r: ReceivedCheer) => {
    const sb = supabase();
    if (!sb || !r.sender) return;
    setError(false);
    try {
      await dismissCheer(sb, me, r.sender.id, r.occasion);
      setList((l) => l.filter((x) => x !== r));
    } catch {
      setError(true);
    }
  };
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
          <View key={`${r.sender?.id}-${r.occasion}`} style={styles.list}>
            <Text testID={`cheer-received-${i}`}>
              {`${r.sender?.display_name ?? "Alguien"} te dice `}
              <Text eu>{gestureText(r.gesture)}</Text>
              {` por ${occasionLabel(r.occasion, "tu")}.`}
            </Text>
            {r.sender && (
              <Button
                testID={`dismiss-cheer-${i}`}
                label="Quitar"
                accessibilityLabel={`Quitar la felicitación de ${r.sender.display_name ?? "Alguien"} por ${occasionLabel(r.occasion, "tu")}`}
                variant="secondary"
                onPress={() => dismiss(r)}
              />
            )}
          </View>
        ))}
        {error && <Text color="danger" accessibilityRole="alert">No se ha podido quitar. Inténtalo de nuevo.</Text>}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.sm },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
