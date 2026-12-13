// Privacidad social (roadmap P54): ocultar el perfil y salir de las ligas. Quién ve qué lo aplica el servidor
// (supabase/migrations/20261216000100_privacy.sql); aquí solo se guarda lo que elige el usuario.
import { useEffect, useState } from "react";
import { StyleSheet, Switch, View } from "react-native";
import { supabase } from "../account/client";
import { useAccount } from "../account/useAccount";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { useTheme } from "../ui/theme";
import { space } from "../ui/tokens";
import { privacy, setPrivacy, type Privacy } from "./api";
import { NeedsAccount, SocialFrame } from "./FriendsScreen";
import { nombres } from "../ui/nombres";

export function PrivacyScreen() {
  const account = useAccount();
  const me = account.status === "signed-in" ? account.id : null;
  return (
    <SocialFrame title="Privacidad">
      <NeedsAccount status={account.status} />
      {me && <Settings me={me} />}
    </SocialFrame>
  );
}

function Settings({ me }: { me: string }) {
  const [state, setState] = useState<Privacy | null>(null);
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);
  useEffect(() => {
    const sb = supabase();
    if (sb) privacy(sb).then((p) => setState(p ?? { hidden: false, leagues: true }), () => setStatus({ text: "No se han podido cargar tus ajustes. Revisa la conexión.", error: true }));
  }, [me]);
  if (!state) return status ? <Status {...status} /> : <Text color="textMuted">Cargando…</Text>;

  const change = async (key: keyof Privacy, value: boolean) => {
    const sb = supabase();
    if (!sb) return;
    const before = state;
    setState({ ...state, [key]: value });
    setStatus(null);
    try {
      await setPrivacy(sb, me, { [key]: value });
      setStatus({ text: "Guardado." });
    } catch {
      setState(before);
      setStatus({ text: "No se ha podido guardar. Inténtalo de nuevo.", error: true });
    }
  };

  return (
    <View style={styles.list}>
      <Toggle
        testID="privacy-hidden"
        label="Ocultar mi perfil"
        value={state.hidden}
        onChange={(v) => void change("hidden", v)}
        text={
          state.hidden
            ? "Nadie te encuentra en las búsquedas ni por tu enlace, y quien te sigue deja de verte. Tú sigues viendo a tus amigos."
            : `Cualquiera con cuenta puede encontrarte por tu nombre y ver tu ${nombres.racha}, tus ${nombres.xp} y tus insignias.`
        }
      />
      <Toggle
        testID="privacy-leagues"
        label={`Participar en ${nombres.liga}`}
        value={state.leagues}
        onChange={(v) => void change("leagues", v)}
        text={
          state.leagues
            ? `Entras en ${nombres.liga} de la semana al terminar tu primera lección.`
            : `No entras en ${nombres.liga} y dejas tu plaza de esta semana. Puedes volver cuando quieras.`
        }
      />
      {status && <Status {...status} />}
    </View>
  );
}

function Toggle(p: { testID: string; label: string; value: boolean; text: string; onChange: (v: boolean) => void }) {
  const { colors } = useTheme();
  return (
    <Card>
      <View style={styles.list}>
        <View style={styles.row}>
          <Text variant="heading" style={styles.flex}>{p.label}</Text>
          <Switch
            testID={p.testID}
            accessibilityLabel={p.label}
            value={p.value}
            onValueChange={p.onChange}
            trackColor={{ false: colors.track, true: colors.primary }}
          />
        </View>
        <Text testID={`${p.testID}-text`} color="textMuted">{p.text}</Text>
      </View>
    </Card>
  );
}

const Status = ({ text, error }: { text: string; error?: boolean }) => (
  <Text testID="privacy-status" color={error ? "danger" : "text"} accessibilityRole={error ? "alert" : undefined} aria-live="polite">
    {text}
  </Text>
);

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { gap: space.md },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
});
