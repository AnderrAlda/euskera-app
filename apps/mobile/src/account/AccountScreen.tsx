// Crear la cuenta o entrar con un código por correo (roadmap P41). Sin contraseña: Supabase Auth manda un código
// de 6 cifras y verifyOtp abre la sesión (si el correo es nuevo, crea la cuenta). El progreso no se toca: es el
// registro local de eventos (ADR 0005), que sigue igual al entrar y al salir; la sincronización (P42) lo sube.
import { router } from "expo-router";
import { useRef, useState } from "react";
import { ScrollView, StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useProgress } from "../progress/ProgressProvider";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { useTheme } from "../ui/theme";
import { radius, space, type } from "../ui/tokens";
import { supabase } from "./client";
import { authErrorText, CODE_LENGTH, cleanCode, cleanEmail, isCode, isEmail } from "./form";
import { useAccount } from "./useAccount";

const back = () => (router.canGoBack() ? router.back() : router.replace("/perfil"));

export function AccountScreen() {
  const account = useAccount();
  return (
    <SafeAreaView style={styles.flex}>
      <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
        <Text variant="title" accessibilityRole="header">Tu cuenta</Text>
        {account.status === "unavailable" && (
          <Text testID="account-unavailable">
            Las cuentas aún no están disponibles en esta versión. Tu progreso sigue guardado en este dispositivo.
          </Text>
        )}
        {account.status === "signed-out" && <SignIn />}
        {account.status === "signed-in" && <SignedIn email={account.email} />}
        <Button testID="back" label="Volver" variant="secondary" onPress={back} />
      </ScrollView>
    </SafeAreaView>
  );
}

function SignIn() {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Cerrojo síncrono contra dobles toques o Enter: el estado de React llega tarde y un segundo envío anula el código.
  const pending = useRef(false);

  const run = async (step: () => Promise<{ error: unknown }>) => {
    if (pending.current) return false;
    pending.current = true;
    setBusy(true);
    setError(null);
    let failed: unknown = null;
    try {
      failed = (await step()).error;
    } catch (e) {
      failed = e ?? new Error("auth");
    }
    pending.current = false;
    setBusy(false);
    if (failed) setError(authErrorText(failed));
    return !failed;
  };

  const to = cleanEmail(email);
  // signInWithOtp crea la cuenta si el correo es nuevo y si no manda el código de entrada: el mismo paso para los dos.
  const send = async (address: string) => {
    const sb = supabase();
    if (sb && (await run(() => sb.auth.signInWithOtp({ email: address, options: { shouldCreateUser: true } })))) {
      setSentTo(address);
      setCode("");
    }
  };
  const verify = async () => {
    const sb = supabase();
    // Si va bien, onAuthStateChange (useAccount) cambia la pantalla a «Has entrado».
    if (sb && sentTo) await run(() => sb.auth.verifyOtp({ email: sentTo, token: code, type: "email" }));
  };

  const errorText = error && (
    <Text testID="account-error" color="danger" accessibilityRole="alert">
      {error}
    </Text>
  );

  if (!sentTo)
    return (
      <View style={styles.list}>
        <Text>
          Crea tu cuenta o entra con tu correo. Te mandamos un código de {CODE_LENGTH} cifras: no hace falta contraseña.
          Lo que llevas hecho en este dispositivo se queda contigo.
        </Text>
        <Text variant="label">Correo electrónico</Text>
        <Field
          testID="email-input"
          accessibilityLabel="Correo electrónico"
          value={email}
          onChangeText={(t) => {
            setEmail(t);
            setError(null);
          }}
          inputMode="email"
          keyboardType="email-address"
          autoComplete="email"
          textContentType="emailAddress"
          autoCapitalize="none"
          onSubmitEditing={() => isEmail(to) && void send(to)}
          placeholder="tu@correo.com"
        />
        {errorText}
        <Button testID="send-code" label="Enviarme el código" disabled={busy || !isEmail(to)} onPress={() => void send(to)} />
      </View>
    );

  return (
    <View style={styles.list}>
      <Text testID="code-sent">{`Te hemos mandado un código a ${sentTo}. Escríbelo aquí; si no lo ves, mira en el correo no deseado.`}</Text>
      <Text variant="label">Código</Text>
      <Field
        testID="code-input"
        accessibilityLabel={`Código de ${CODE_LENGTH} cifras`}
        value={code}
        onChangeText={(t) => {
          setCode(cleanCode(t));
          setError(null);
        }}
        inputMode="numeric"
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={CODE_LENGTH}
        autoFocus
        onSubmitEditing={() => isCode(code) && void verify()}
        placeholder={"0".repeat(CODE_LENGTH)}
      />
      {errorText}
      <Button testID="verify" label="Entrar" disabled={busy || !isCode(code)} onPress={() => void verify()} />
      <Button testID="resend" label="Mandar otro código" variant="secondary" disabled={busy} onPress={() => void send(sentTo)} />
      <Button
        testID="change-email"
        label="Cambiar de correo"
        variant="secondary"
        disabled={busy}
        onPress={() => {
          setSentTo(null);
          setError(null);
        }}
      />
    </View>
  );
}

function SignedIn({ email }: { email: string }) {
  const { xp, streak } = useProgress();
  const [error, setError] = useState<string | null>(null);
  const signOut = async () => {
    // scope "local": cierra la sesión de este dispositivo; el progreso local no se borra.
    const res = await supabase()?.auth.signOut({ scope: "local" });
    setError(res?.error ? authErrorText(res.error) : null);
  };
  return (
    <View style={styles.list}>
      <Card>
        <View style={styles.list}>
          <Text testID="signed-in" variant="heading">{`Has entrado como ${email}`}</Text>
          <Text testID="account-progress">{`Tu progreso sigue contigo: ${xp} XP y ${streak} ${streak === 1 ? "día" : "días"} de racha.`}</Text>
        </View>
      </Card>
      <Text color="textMuted">Al cerrar sesión, tu progreso sigue guardado en este dispositivo.</Text>
      {error && (
        <Text testID="account-error" color="danger" accessibilityRole="alert">
          {error}
        </Text>
      )}
      <Button testID="sign-out" label="Cerrar sesión" variant="secondary" onPress={() => void signOut()} />
    </View>
  );
}

function Field(props: TextInputProps) {
  const { colors } = useTheme();
  return (
    <TextInput
      autoCorrect={false}
      placeholderTextColor={colors.textMuted}
      {...props}
      style={[styles.input, type.body, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { padding: space.xl, gap: space.lg },
  list: { gap: space.md },
  input: { borderWidth: 2, borderRadius: radius.md, padding: space.lg },
});
