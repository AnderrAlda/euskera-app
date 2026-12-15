// /lasterketa (P30): el reto contrarreloj. Empareja palabras aprendidas con su significado durante un minuto; cada
// tablero completo trae otro y emparejar mal quita segundos. Cada intento cuenta para el repaso espaciado como respuesta
// de práctica (fallar no cuesta vidas). El reloj y el tablero viven en el reductor puro `practice/race.ts`.
import { router } from "expo-router";
import { useEffect, useMemo, useReducer, useState } from "react";
import { StyleSheet, Vibration, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Tile } from "../exercises/Tile";
import { usePinnedPack } from "../course/updates";
import { race, startRace, type RacePair, type RaceState } from "../practice/race";
import { learnedWords } from "../practice/words";
import { useProgress } from "../progress/ProgressProvider";
import { loadSettings } from "../settings/settings";
import { Button } from "../ui/Button";
import { nombres } from "../ui/nombres";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";

const back = () => (router.canGoBack() ? router.back() : router.replace("/practica"));
const TICK_MS = 250;
/** Un salto mayor es que la app estuvo en segundo plano o la pestaña oculta: ese rato no cuenta. */
const MAX_STEP_MS = 1_000;
const parejas = (n: number) => `${n} ${n === 1 ? "pareja" : "parejas"}`;

export default function Lasterketa() {
  const pack = usePinnedPack();
  const { srs } = useProgress();
  // Las palabras se fijan al abrir: lo que se responde durante el reto no cambia el tablero.
  const [words] = useState(() => (pack ? learnedWords(pack, srs, () => false) : []));
  const [seed, setSeed] = useState(() => String(Date.now()));
  const first = useMemo(() => startRace(words, seed), [words, seed]);
  if (!pack || !first) {
    return (
      <SafeAreaView style={styles.center}>
        <Text testID="race-empty" variant="heading" accessibilityRole="alert">Haz una lección y aquí tendrás tu reto.</Text>
        <Button testID="race-back" variant="secondary" label="Volver" onPress={back} />
      </SafeAreaView>
    );
  }
  return <Race key={seed} first={first} again={() => setSeed(String(Date.now()))} />;
}

function Race({ first, again }: { first: RaceState; again: () => void }) {
  const progress = useProgress();
  const [state, dispatch] = useReducer(race, first);
  const { over, last } = state;

  // El reloj: cada tick descuenta lo que ha pasado de verdad, no lo que debería haber pasado.
  useEffect(() => {
    if (over) return;
    let at = Date.now();
    const id = setInterval(() => {
      const now = Date.now();
      dispatch({ type: "tick", ms: Math.min(now - at, MAX_STEP_MS) });
      at = now;
    }, TICK_MS);
    return () => clearInterval(id);
  }, [over]);

  // Cada intento, una respuesta de práctica sobre la palabra en euskera. No se espera: el reloj no se para.
  useEffect(() => {
    if (!last) return;
    progress.record({ type: "answer", verdict: last.ok ? "correct" : "wrong", words: [last.id], tags: [], practice: true }).catch(() => {});
    if (!last.ok && loadSettings().vibration) Vibration.vibrate(50);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo una vez por intento (`n`)
  }, [last?.n]);

  if (over) {
    return (
      <SafeAreaView style={styles.center}>
        <Text testID="race-done" variant="heading" accessibilityRole="header">¡Tiempo!</Text>
        <View accessibilityRole="alert" style={styles.summary}>
          <Text testID="race-score">{`${parejas(state.matched)} en un minuto`}</Text>
          <Text testID="race-mistakes" color="textMuted">{state.mistakes === 0 ? "Sin fallos" : `${state.mistakes} ${state.mistakes === 1 ? "fallo" : "fallos"}`}</Text>
        </View>
        <Button testID="race-again" label="Otra vez" onPress={again} />
        <Button testID="race-back" variant="secondary" label="Volver" onPress={back} />
      </SafeAreaView>
    );
  }

  const seconds = Math.ceil(state.left / 1000);
  const byId = (id: string) => state.pool.find((p) => p.id === id)!;
  // Lo último que pasó, en texto: no depende del color y el lector lo anuncia (también el acierto que cierra un tablero).
  const status = state.wrong
    ? `«${byId(state.wrong.eu).eu}» y «${byId(state.wrong.es).es}» no son pareja.`
    : last?.ok
      ? `«${byId(last.id).eu}» es «${byId(last.id).es}».`
      : "";
  const column = (side: "eu" | "es", list: RacePair[]) => (
    <View role="group" aria-label={side === "eu" ? "Euskera" : "Castellano"} style={styles.column}>
      {list.map((p, i) => {
        const done = state.done.includes(p.id);
        const chosen = state.chosen?.side === side && state.chosen.id === p.id;
        return (
          <Tile
            // Por posición: al repartir otro tablero las fichas se reutilizan y el foco del teclado no se pierde.
            key={i}
            testID={`race-${side}-${p.id}`}
            label={p[side]}
            accessibilityLabel={done ? `${p[side]}, emparejada` : undefined}
            eu={side === "eu"}
            toggle
            state={done ? "done" : state.wrong?.[side] === p.id ? "wrong" : chosen ? "selected" : "idle"}
            onPress={() => dispatch({ type: "pick", side, id: p.id })}
          />
        );
      })}
    </View>
  );

  return (
    <SafeAreaView style={styles.flex}>
      <View style={styles.screen}>
        <View style={styles.top}>
          <Text variant="heading" accessibilityRole="header">{nombres.reto}</Text>
          <Button testID="race-quit" variant="secondary" label="Salir" onPress={back} />
        </View>
        <View style={styles.top}>
          <Text testID="race-clock" variant="title" role="timer" accessibilityLabel={`Quedan ${seconds} segundos`} color={seconds <= 10 ? "danger" : "text"}>
            {`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`}
          </Text>
          <Text testID="race-count">{parejas(state.matched)}</Text>
        </View>
        <Text color="textMuted">Empareja cada palabra con su significado.</Text>
        <View style={styles.columns}>
          {column("eu", state.board.eu)}
          {column("es", state.board.es)}
        </View>
        <Text testID="race-status" aria-live="polite">{status}</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, justifyContent: "center", gap: space.lg, padding: space.xl },
  screen: { flex: 1, padding: space.xl, gap: space.md },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  columns: { flexDirection: "row", gap: space.md },
  column: { flex: 1, gap: space.sm },
  summary: { gap: space.sm },
});
