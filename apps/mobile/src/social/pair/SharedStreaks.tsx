// Racha compartida (roadmap P51), en Amigos: invitar a alguien a quien sigues, aceptar, y ver la racha de los dos y el
// reto de la semana. Los días los da el servidor (pair_days) cuando se sincroniza el registro de cada uno.
import type { LocalDay } from "@euskera/core";
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { supabase } from "../../account/client";
import { localDay } from "../../progress/log";
import { useProgress } from "../../progress/ProgressProvider";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { nombres } from "../../ui/nombres";
import { ProgressBar } from "../../ui/ProgressBar";
import { Text } from "../../ui/Text";
import { space } from "../../ui/tokens";
import type { PublicProfile } from "../profile";
import { profileName } from "../ProfileCard";
import { acceptPair, endPair, invitePair, myPairs, pairDays } from "./api";
import { other, pairStatus, practisedDays, type Pair, type PairStatus } from "./pair";

type Loaded = { pair: Pair; status: PairStatus | null };

async function load(me: string, here: ReadonlySet<LocalDay>): Promise<Loaded[] | null> {
  const sb = supabase();
  if (!sb) return null;
  const today = localDay(new Date());
  const pairs = await myPairs(sb);
  return Promise.all(
    pairs.map(async (pair) => ({ pair, status: pair.status === "active" ? pairStatus(pair, await pairDays(sb, pair.id), me, today, here) : null })),
  );
}

/** Mis parejas con su estado, e invitar, aceptar o terminar. `list` es null mientras carga o si no se ha podido cargar. */
export function usePairs(me: string) {
  const [list, setList] = useState<Loaded[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const { log } = useProgress();
  const here = useMemo(() => practisedDays(log), [log]);
  useEffect(() => {
    let current = true;
    load(me, here).then(
      (l) => current && setList(l),
      () => current && setError("No se han podido cargar tus rachas compartidas. Revisa la conexión."),
    );
    return () => {
      current = false;
    };
  }, [me, here, version]);
  const act = async (f: (sb: NonNullable<ReturnType<typeof supabase>>) => Promise<unknown>, failure: string) => {
    const sb = supabase();
    if (!sb || busy) return;
    setBusy(true);
    setError(null);
    try {
      await f(sb);
    } catch (e) {
      // 23505: ya hay una pareja con esa persona (quizá te invitó a la vez).
      setError((e as { code?: string }).code === "23505" ? "Ya caminas con esta persona, o te ha invitado: mira arriba." : failure);
    } finally {
      setBusy(false);
    }
    setVersion((v) => v + 1);
  };
  return {
    list,
    error,
    withFriend: (id: string) => list?.find((l) => other(l.pair, me).id === id) ?? null,
    invite: (id: string) => act((sb) => invitePair(sb, id), "No se ha podido mandar la invitación. Inténtalo de nuevo."),
    accept: (id: string) => act((sb) => acceptPair(sb, id), "No se ha podido aceptar. Inténtalo de nuevo."),
    end: (id: string) => act((sb) => endPair(sb, id), "No se ha podido guardar. Inténtalo de nuevo."),
  };
}
type Pairs = ReturnType<typeof usePairs>;

/** En la tarjeta de un amigo: invitarle a caminar juntos si aún no hay pareja con él. */
export function PairInviteButton({ p, pairs }: { p: PublicProfile; pairs: Pairs }) {
  if (!pairs.list || pairs.withFriend(p.id)) return null;
  return (
    <Button
      testID={`pair-invite-${p.id}`}
      label="Caminar juntos"
      accessibilityLabel={`Invitar a ${profileName(p)} a una ${nombres.racha} compartida`}
      variant="secondary"
      onPress={() => pairs.invite(p.id)}
    />
  );
}

export function SharedStreaks({ me, pairs }: { me: string; pairs: Pairs }) {
  if (!pairs.list?.length && !pairs.error) return null;
  return (
    <View style={styles.list}>
      <Text variant="heading" accessibilityRole="header">{nombres.rachaCompartida}</Text>
      <Text color="textMuted">Una {nombres.racha} entre dos: sube cada día que practicáis los dos.</Text>
      {pairs.error && <Text color="danger" accessibilityRole="alert">{pairs.error}</Text>}
      {pairs.list?.map((l) => <PairCard key={l.pair.id} me={me} l={l} pairs={pairs} />)}
    </View>
  );
}

function PairCard({ me, l: { pair, status }, pairs }: { me: string; l: Loaded; pairs: Pairs }) {
  const friend = other(pair, me);
  const name = friend.player?.display_name ?? "Alguien";
  const id = `pair-${friend.id}`;
  if (!status) {
    const invited = pair.partner === me;
    return (
      <Card>
        <View testID={id} style={styles.list}>
          <Text>{invited ? `${name} te invita a una ${nombres.racha} compartida.` : `Esperando a que ${name} acepte tu invitación.`}</Text>
          {invited && <Button testID={`pair-accept-${friend.id}`} label="Aceptar" onPress={() => pairs.accept(pair.id)} />}
          <Button testID={`pair-end-${friend.id}`} label={invited ? "Rechazar" : "Cancelar"} variant="secondary" onPress={() => pairs.end(pair.id)} />
        </View>
      </Card>
    );
  }
  const { streak, week } = status;
  const days = (n: number) => `${n} ${n === 1 ? "día" : "días"}`;
  return (
    <Card>
      <View testID={id} style={styles.list}>
        <Text variant="heading">{name} y tú</Text>
        <Text testID={`pair-streak-${friend.id}`} accessibilityLabel={`${nombres.racha} compartida: ${days(streak)}`}>
          {nombres.racha} compartida: {days(streak)}
        </Text>
        <Text testID={`pair-today-${friend.id}`} color="textMuted">
          Hoy: {status.today.mine ? "tú ya has practicado" : "te falta practicar"} · {name} {status.today.theirs ? "ya ha practicado" : "aún no"}
        </Text>
        <Text testID={`pair-week-${friend.id}`}>
          Reto de la semana: {week.total} de {week.goal} días entre los dos{week.done ? ". ¡Cumplido!" : ""}
        </Text>
        <ProgressBar value={week.total / week.goal} accessibilityLabel={`Reto de la semana: ${week.total} de ${week.goal} días`} />
        <Text color="textMuted">Tú {days(week.mine)} · {name} {days(week.theirs)}</Text>
        <Button testID={`pair-end-${friend.id}`} label="Dejar de caminar juntos" accessibilityLabel={`Terminar la ${nombres.racha} compartida con ${name}`} variant="secondary" onPress={() => pairs.end(pair.id)} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({ list: { gap: space.md } });
