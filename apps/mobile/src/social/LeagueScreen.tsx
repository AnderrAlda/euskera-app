// La liga de la semana (roadmap P49): la clasificación del grupo con el usuario en su puesto.
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Avatar } from "../account/Avatar";
import { supabase } from "../account/client";
import { useAccount } from "../account/useAccount";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";
import { NeedsAccount, SocialFrame } from "./FriendsScreen";
import { daysLeft, fetchLeague, lastWeekText, leagueName, rowLabel, type League, type LeagueRow } from "./league";
import { cuenta, nombres } from "../ui/nombres";

export function LeagueScreen() {
  const account = useAccount();
  const me = account.status === "signed-in" ? account.id : null;
  return (
    <SocialFrame title={`${nombres.liga} de la semana`}>
      <NeedsAccount status={account.status} />
      {me && <Standings />}
    </SocialFrame>
  );
}

function Standings() {
  const [league, setLeague] = useState<League | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const sb = supabase();
    if (sb) fetchLeague(sb).then((l) => (setLeague(l), setError(null)), () => setError(`No se ha podido cargar ${nombres.liga}. Revisa la conexión.`));
  }, [version]);
  if (error)
    return (
      <View style={styles.list}>
        <Text testID="league-error" color="danger" accessibilityRole="alert">{error}</Text>
        <Button testID="league-retry" label="Reintentar" variant="secondary" onPress={() => setVersion((v) => v + 1)} />
      </View>
    );
  if (!league) return <Text color="textMuted">Cargando {nombres.liga}…</Text>;
  const today = new Date().toISOString().slice(0, 10);
  const left = daysLeft(league.week, today);
  const last = lastWeekText(league.last, league.week);
  return (
    <View style={styles.list}>
      <Text testID="league-name" variant="heading" accessibilityRole="header">{leagueName(league.tier)}</Text>
      {last && <Text testID="league-last">{last}</Text>}
      {league.joined ? (
        <>
          <Text color="textMuted">{`Quedan ${left} ${left === 1 ? "día" : "días"}. Suben los primeros y bajan los últimos.`}</Text>
          <View style={styles.list} accessibilityRole="list">
            {league.standings.map((r) => <Row key={r.id} r={r} />)}
          </View>
        </>
      ) : league.optedOut ? (
        <View style={styles.list}>
          <Text testID="league-opted-out">Has salido de {nombres.liga}. Puedes volver cuando quieras desde Privacidad.</Text>
          <Button testID="open-privacy" label="Privacidad" variant="secondary" onPress={() => router.push("/privacidad")} />
        </View>
      ) : (
        <Text testID="league-not-joined">Termina una lección esta semana para entrar en {nombres.liga}.</Text>
      )}
    </View>
  );
}

function Row({ r }: { r: LeagueRow }) {
  const mark = r.zone === "up" ? "▲" : r.zone === "down" ? "▼" : " ";
  return (
    <Card testID={r.me ? "league-me" : `league-row-${r.rank}`} selected={r.me}>
      <View accessible accessibilityLabel={rowLabel(r)} style={styles.row}>
        <Text variant="heading" style={styles.rank}>{`${r.rank}`}</Text>
        <Avatar id={r.id} avatar={r.avatar} size={24} />
        <Text style={styles.name} variant={r.me ? "heading" : "body"}>{r.me ? "Tú" : (r.name ?? "Sin nombre")}</Text>
        <Text>{cuenta.xp(r.xp)}</Text>
        <Text color={r.zone === "down" ? "danger" : "success"}>{mark}</Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.md },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  rank: { minWidth: 32 },
  name: { flex: 1 },
});
