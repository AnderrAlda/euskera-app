// Duelos (roadmap P52): la lista de retos (/duelo) y la partida (/duelo?d=<id>), con el avance del otro en tiempo real.
// El tiempo real es Supabase Realtime; si el canal no está en marcha, se relee cada pocos segundos.
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { supabase } from "../../account/client";
import { useAccount } from "../../account/useAccount";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { nombres } from "../../ui/nombres";
import { Text } from "../../ui/Text";
import { space } from "../../ui/tokens";
import { NeedsAccount, SocialFrame } from "../FriendsScreen";
import {
  answer,
  loadDuel,
  myDuels,
  respond,
  watchDuel,
  type DuelRow,
  type Player,
} from "./api";
import { mergeAnswers, nextQuestion, score, type Answer } from "./duel";

const POLL_OFFLINE_MS = 2000;
const POLL_LIVE_MS = 15000;

const now = () => Date.now();
const nameOf = (p: Player | null) => p?.display_name ?? "Sin nombre";
const rival = (d: DuelRow, me: string) =>
  d.challenger === me ? d.opponent_p : d.challenger_p;

export function DuelScreen() {
  const { d } = useLocalSearchParams<{ d?: string }>();
  const account = useAccount();
  const me = account.status === "signed-in" ? account.id : null;
  return (
    <SocialFrame title={nombres.duelo}>
      <NeedsAccount status={account.status} />
      {me && (d ? <Game key={d} me={me} id={d} /> : <DuelList me={me} />)}
    </SocialFrame>
  );
}

function DuelList({ me }: { me: string }) {
  const [list, setList] = useState<DuelRow[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const sb = supabase();
    if (sb) myDuels(sb).then(setList, () => setError(true));
  }, []);
  if (error)
    return (
      <Text testID="duels-error" color="danger" accessibilityRole="alert">
        No se han podido cargar los duelos. Revisa la conexión.
      </Text>
    );
  if (!list) return <Text color="textMuted">Cargando los duelos…</Text>;
  if (list.length === 0)
    return (
      <Text testID="duels-empty">
        Aún no tienes duelos. Reta a alguien desde Amigos.
      </Text>
    );
  return (
    <View style={styles.list}>
      {list.map((d) => {
        const name = nameOf(rival(d, me));
        const text =
          d.status === "declined"
            ? d.challenger === me
              ? `${name} ha rechazado tu reto.`
              : `Rechazaste el reto de ${name}.`
            : d.status === "pending"
              ? d.challenger === me
                ? `Has retado a ${name}. Esperando respuesta.`
                : `${name} te reta a un duelo.`
              : `Duelo con ${name}.`;
        return (
          <Card key={d.id} testID={`duel-${d.id}`}>
            <View style={styles.list}>
              <Text>{text}</Text>
              {d.status !== "declined" && (
                <Button
                  testID={`open-duel-${d.id}`}
                  label="Abrir"
                  accessibilityLabel={`Abrir el duelo con ${name}`}
                  variant="secondary"
                  onPress={() => router.push(`/duelo?d=${d.id}`)}
                />
              )}
            </View>
          </Card>
        );
      })}
    </View>
  );
}

/** El duelo y sus respuestas, al día: Realtime y, de respaldo, relectura periódica. */
function useDuel(id: string) {
  const [state, setState] = useState<{
    duel: DuelRow | null;
    answers: Answer[];
  } | null>(null);
  const [error, setError] = useState(false);
  const [live, setLive] = useState(false);
  const reload = useCallback(() => {
    const sb = supabase();
    // Las respuestas no se borran nunca: una relectura que salió antes de responder no debe quitar la recién mandada.
    if (sb)
      loadDuel(sb, id).then(
        (s) => (
          setState((prev) => ({
            ...s,
            answers: mergeAnswers(prev?.answers ?? [], s.answers),
          })),
          setError(false)
        ),
        () => setError(true),
      );
  }, [id]);
  useEffect(() => {
    const sb = supabase();
    if (!sb) return;
    reload();
    return watchDuel(sb, id, reload, (on) => {
      setLive(on);
      if (on) reload(); // lo que pasó mientras el canal se abría
    });
  }, [id, reload]);
  // Sin nada que esperar (no existe, rechazado o terminado) no se relee.
  const over =
    (state && !state.duel) ||
    state?.duel?.status === "declined" ||
    (state?.duel &&
      score(state.duel, state.answers, state.duel.challenger).done);
  useEffect(() => {
    if (over) return;
    const t = setInterval(reload, live ? POLL_LIVE_MS : POLL_OFFLINE_MS);
    return () => clearInterval(t);
  }, [live, over, reload]);
  return { state, setState, error, reload };
}

function Game({ me, id }: { me: string; id: string }) {
  const { state, setState, error, reload } = useDuel(id);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [last, setLast] = useState<{ correct: boolean; answer: string } | null>(
    null,
  );
  const shownAt = useRef(0);
  const duel = state?.duel;
  const q =
    duel && duel.status === "active"
      ? nextQuestion(duel, state.answers, me)
      : null;
  useEffect(() => {
    shownAt.current = now();
  }, [q]);

  if (!state)
    return error ? (
      <Text color="danger" accessibilityRole="alert">
        No se ha podido cargar el duelo. Revisa la conexión.
      </Text>
    ) : (
      <Text color="textMuted">Cargando el duelo…</Text>
    );
  if (!duel)
    return <Text testID="duel-missing">Ese duelo no existe o no es tuyo.</Text>;
  const name = nameOf(rival(duel, me));

  if (duel.status === "declined")
    return (
      <Text testID="duel-declined">
        {duel.challenger === me
          ? `${name} ha rechazado tu reto.`
          : `Rechazaste el reto de ${name}.`}
      </Text>
    );
  if (duel.status === "pending") {
    if (duel.challenger === me)
      return (
        <Text
          testID="duel-waiting"
          aria-live="polite"
        >{`Has retado a ${name}. En cuanto acepte, empezáis los dos a la vez.`}</Text>
      );
    const decide = async (accept: boolean) => {
      const sb = supabase();
      if (!sb) return;
      setFailed(null);
      try {
        await respond(sb, duel.id, accept);
        reload();
      } catch {
        setFailed("No se ha podido responder. Inténtalo de nuevo.");
      }
    };
    return (
      <View style={styles.list}>
        <Text testID="duel-invite">{`${name} te reta a un duelo: ${duel.questions.length} preguntas rápidas. Gana quien más acierte y, si empatáis, quien vaya más rápido.`}</Text>
        <Button
          testID="duel-accept"
          label="Aceptar el reto"
          onPress={() => decide(true)}
        />
        <Button
          testID="duel-decline"
          label="Rechazar"
          variant="secondary"
          onPress={() => decide(false)}
        />
        {failed && (
          <Text color="danger" accessibilityRole="alert">
            {failed}
          </Text>
        )}
      </View>
    );
  }

  const s = score(duel, state.answers, me);
  const total = duel.questions.length;
  const pick = async (choice: number) => {
    const sb = supabase();
    if (!sb || sending.current || q === null) return;
    sending.current = true; // un doble toque no manda dos respuestas
    setBusy(true);
    setFailed(null);
    const ms = Math.min(now() - shownAt.current, 600000);
    try {
      const correct = await answer(sb, duel.id, q, choice, ms);
      const question = duel.questions[q];
      setLast({ correct, answer: question.options[question.answer] });
      setState(
        (st) =>
          st && {
            ...st,
            answers: mergeAnswers(st.answers, [{ player: me, q, correct, ms }]),
          },
      );
    } catch {
      setFailed("No se ha podido mandar la respuesta. Inténtalo de nuevo.");
      reload();
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  return (
    <View style={styles.list}>
      <Card>
        <View style={styles.row}>
          <Text
            testID="duel-me"
            style={styles.flex}
          >{`Tú: ${s.me.correct} aciertos · ${s.me.answered}/${total}`}</Text>
          <Text
            testID="duel-them"
            style={styles.flex}
            aria-live="polite"
          >{`${name}: ${s.them.answered}/${total}`}</Text>
        </View>
      </Card>
      {last && (
        <Text
          testID="duel-feedback"
          color={last.correct ? "success" : "danger"}
          aria-live="polite"
        >
          {last.correct ? "¡Bien!" : `Era «${last.answer}».`}
        </Text>
      )}
      {q !== null ? (
        <View style={styles.list}>
          <Text color="textMuted">{`Pregunta ${q + 1} de ${total}. ¿Qué significa?`}</Text>
          <Text testID="duel-prompt" variant="heading" eu>
            {duel.questions[q].prompt}
          </Text>
          {duel.questions[q].options.map((o, i) => (
            <Button
              key={i}
              testID={`duel-option-${i}`}
              label={o}
              variant="secondary"
              disabled={busy}
              onPress={() => pick(i)}
            />
          ))}
        </View>
      ) : s.done ? (
        <Card testID="duel-result" selected>
          <View style={styles.list}>
            <Text
              variant="heading"
              accessibilityRole="header"
              aria-live="polite"
            >
              {s.outcome === "win"
                ? "¡Has ganado!"
                : s.outcome === "lose"
                  ? `Ha ganado ${name}.`
                  : "¡Empate!"}
            </Text>
            <Text testID="duel-final">{`Tú: ${s.me.correct} de ${total} en ${seconds(s.me.ms)} · ${name}: ${s.them.correct} de ${total} en ${seconds(s.them.ms)}`}</Text>
          </View>
        </Card>
      ) : (
        <Text
          testID="duel-waiting-rival"
          aria-live="polite"
        >{`Has terminado. Esperando a que ${name} termine…`}</Text>
      )}
      {failed && (
        <Text color="danger" accessibilityRole="alert">
          {failed}
        </Text>
      )}
    </View>
  );
}

const seconds = (ms: number) => `${(ms / 1000).toFixed(1).replace(".", ",")} s`;

const styles = StyleSheet.create({
  list: { gap: space.md },
  row: { flexDirection: "row", gap: space.md },
  flex: { flex: 1 },
});
