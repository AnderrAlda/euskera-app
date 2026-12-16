// Editar el perfil, el motivo, repetir la prueba de nivel, reiniciar el progreso, exportar y borrar (roadmap P43).
// Reiniciar es un evento `reset` (ADR 0005): el registro sigue entero y la derivación empieza de cero.
// Borrar la cuenta borra en el servidor (delete_account, en cascada) y después el progreso de este dispositivo.
import { router } from "expo-router";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Image, Platform, Share, StyleSheet, View } from "react-native";
import { forgetAnswers, loadAnswers, saveAnswers, subscribe, type Answers } from "../onboarding/answers";
import { REASON_OPTIONS } from "../onboarding/OnboardingScreen";
import { refreshReminders } from "../notify/notifications";
import { saveReminder } from "../notify/reminder";
import { localDay } from "../progress/log";
import { useProgress } from "../progress/ProgressProvider";
import { supabaseRemote } from "../progress/remote";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";
import { myInviteCode, privacy } from "../social/api";
import { PUBLIC_COLUMNS, type PublicProfile } from "../social/profile";
import { supabase } from "./client";
import { AVATARS, buildExport, cleanName, isName, NAME_MAX, serverEvents, type AccountData, type AvatarId } from "./data";
import { Avatar, usePhotoUrl } from "./Avatar";
import { Field } from "./Field";
import { pickPhoto } from "./pickPhoto";
import { PHOTO, removePhoto, uploadPhoto } from "./photo";
import { nombres } from "../ui/nombres";

type SignedIn = { id: string; email: string };

const Status = ({ id, text, error }: { id: string; text: string | null; error?: boolean }) =>
  text ? (
    <Text testID={id} color={error ? "danger" : "textMuted"} accessibilityRole={error ? "alert" : undefined} aria-live="polite">
      {text}
    </Text>
  ) : null;

/** Nombre y avatar de la cuenta (public.profiles); el avatar puede ser la foto propia (#133). */
export function ProfileEditor({ account }: { account: SignedIn }) {
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState<AvatarId | null>(null);
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  // Cada subida o borrado de la foto vuelve a pedir su URL.
  const [photoVersion, setPhotoVersion] = useState(0);
  const photo = usePhotoUrl(account.id, photoVersion);
  useEffect(() => {
    supabase()
      ?.from("profiles")
      .select("display_name,avatar")
      .eq("id", account.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!data) return;
        setName(data.display_name ?? "");
        setAvatar(data.avatar ?? null);
      });
  }, [account.id]);
  const clean = cleanName(name);
  const save = async () => {
    const sb = supabase();
    if (!sb) return;
    setBusy(true);
    const { error } = await sb.from("profiles").update({ display_name: clean, avatar }).eq("id", account.id);
    setBusy(false);
    setStatus(error ? { text: "No se ha podido guardar. Inténtalo de nuevo.", error: true } : { text: "Guardado." });
  };
  const photoTask = async (task: (sb: NonNullable<ReturnType<typeof supabase>>) => Promise<string | null>) => {
    const sb = supabase();
    if (!sb || busy) return;
    setBusy(true);
    setStatus(null);
    try {
      const done = await task(sb);
      if (done) setStatus({ text: done });
    } catch {
      setStatus({ text: "No se ha podido cambiar la foto. Inténtalo de nuevo.", error: true });
    }
    setPhotoVersion((v) => v + 1);
    setBusy(false);
  };
  const choosePhoto = () =>
    photoTask(async (sb) => {
      const jpeg = await pickPhoto();
      if (!jpeg) return null;
      await uploadPhoto(sb, account.id, jpeg);
      setAvatar(PHOTO);
      return "Foto subida. Guarda el perfil para usarla.";
    });
  // Quitarla la borra del servidor. Si era el avatar, primero el perfil se queda sin avatar: si después falla
  // el borrado, nadie ve un avatar vacío y se puede reintentar.
  const deletePhoto = () =>
    photoTask(async (sb) => {
      if (avatar === PHOTO) {
        const { error } = await sb.from("profiles").update({ avatar: null }).eq("id", account.id);
        if (error) throw error;
        setAvatar(null);
      }
      await removePhoto(sb, account.id);
      return "Foto borrada.";
    });
  return (
    <View style={styles.list}>
      <Text variant="heading" accessibilityRole="header">Tu perfil</Text>
      <Text variant="label">Nombre</Text>
      <Field
        testID="name-input"
        accessibilityLabel="Nombre"
        value={name}
        maxLength={NAME_MAX}
        autoComplete="name"
        onChangeText={(t) => {
          setName(t);
          setStatus(null);
        }}
        placeholder="Cómo quieres que te vean"
      />
      <Text variant="label">Avatar</Text>
      <View style={styles.row}>
        <Avatar id={account.id} avatar={avatar} size={64} testID="profile-avatar" />
        <Button testID="choose-photo" label={photo ? "Cambiar la foto" : "Subir una foto"} variant="secondary" disabled={busy} onPress={() => void choosePhoto()} />
      </View>
      <View style={styles.grid} accessibilityRole="radiogroup" aria-label="Avatar">
        {photo && (
          <View style={styles.cell}>
            <Card testID="avatar-argazkia" selected={avatar === PHOTO} onPress={() => (setAvatar(PHOTO), setStatus(null))}>
              <Image source={{ uri: photo }} accessibilityLabel="Tu foto" style={styles.thumb} />
            </Card>
          </View>
        )}
        {AVATARS.map((a) => (
          <View key={a.id} style={styles.cell}>
            <Card testID={`avatar-${a.id}`} selected={avatar === a.id} onPress={() => (setAvatar(a.id), setStatus(null))}>
              <Text variant="title" accessibilityLabel={a.label} style={styles.center}>{a.emoji}</Text>
            </Card>
          </View>
        ))}
      </View>
      {photo && <Button testID="delete-photo" label="Borrar la foto" variant="secondary" disabled={busy} onPress={() => void deletePhoto()} />}
      <Status id="profile-status" text={status?.text ?? null} error={status?.error} />
      <Button testID="save-profile" label="Guardar perfil" disabled={busy || !isName(clean)} onPress={() => void save()} />
    </View>
  );
}

/** El motivo (reajusta la práctica personalizada), repetir la prueba de nivel y reiniciar el progreso. */
export function LearningSection() {
  const { record } = useProgress();
  // La instantánea tiene que ser estable: el motivo (texto), no el objeto que loadAnswers crea en cada lectura.
  const reason = useSyncExternalStore(subscribe, () => loadAnswers()?.reason ?? null, () => null);
  const [confirm, setConfirm] = useState(false);
  const [done, setDone] = useState(false);
  const pending = useRef(false);
  const reset = async () => {
    if (pending.current) return;
    pending.current = true;
    await record({ type: "reset" });
    pending.current = false;
    setConfirm(false);
    setDone(true);
  };
  return (
    <View style={styles.list}>
      <Text variant="heading" accessibilityRole="header">Tu aprendizaje</Text>
      {reason && (
        <>
          <Text variant="label">Para qué quieres el euskera</Text>
          <View style={styles.list} accessibilityRole="radiogroup" aria-label="Para qué quieres el euskera">
            {REASON_OPTIONS.map((o) => (
              <Card key={o.value} testID={`reason-${o.value}`} selected={reason === o.value} onPress={() => changeReason(o.value)}>
                <Text>{o.title}</Text>
              </Card>
            ))}
          </View>
          <Text color="textMuted">La práctica personalizada se ajusta a tu motivo.</Text>
        </>
      )}
      <Button testID="repeat-placement" label="Repetir la prueba de nivel" variant="secondary" onPress={() => router.push("/nivel")} />
      {!confirm ? (
        <Button testID="reset" label="Reiniciar el progreso" variant="secondary" onPress={() => (setConfirm(true), setDone(false))} />
      ) : (
        <Card testID="reset-confirm">
          <View style={styles.list}>
            <Text>Empezarás desde la primera lección, con {nombres.xp}, {nombres.racha}, {nombres.moneda} y los logros a cero. No se puede deshacer.</Text>
            <Button testID="reset-yes" label="Sí, empezar de cero" onPress={() => void reset()} />
            <Button testID="reset-no" label="Cancelar" variant="secondary" onPress={() => setConfirm(false)} />
          </View>
        </Card>
      )}
      <Status id="reset-done" text={done ? "Tu progreso empieza de cero." : null} />
    </View>
  );
}

function changeReason(reason: Answers["reason"]) {
  const answers = loadAnswers();
  if (answers) saveAnswers({ ...answers, reason });
}

/** Exportar los datos en JSON y, con cuenta, borrarla. */
export function DataSection({ account }: { account: SignedIn | null }) {
  const { log, wipe } = useProgress();
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const pending = useRef(false);
  const once = async (task: () => Promise<void>) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setStatus(null);
    try {
      await task();
    } catch {
      setStatus({ text: "No se ha podido completar. Comprueba la red e inténtalo de nuevo.", error: true });
    }
    pending.current = false;
    setBusy(false);
  };

  const exportData = () =>
    once(async () => {
      const sb = account && supabase();
      let profile: AccountData | null = null;
      let server: Awaited<ReturnType<typeof serverEvents>> = [];
      if (sb && account) {
        const [{ data, error }, privacySettings, inviteCode, follows, cheers, duels, duelAnswers, streakPairs, subscription] = await Promise.all([
          sb.from("profiles").select(PUBLIC_COLUMNS).eq("id", account.id).maybeSingle<PublicProfile>(),
          privacy(sb), // P54
          myInviteCode(sb),
          sb.from("follows").select("follower,followee,created_at"), // RLS: solo los de esta cuenta
          sb.from("cheers").select("sender,recipient,gesture,occasion,created_at").order("created_at"), // RLS: las mandadas y las recibidas
          sb.from("duels").select("id,challenger,opponent,questions,status,created_at,started_at").order("created_at"), // RLS: en los que estoy
          sb.from("duel_answers").select("duel,player,q,choice,correct,ms,created_at").order("created_at"),
          sb.from("streak_pairs").select("id,inviter,partner,status,created_at,started_at").order("created_at"), // P51; RLS: las mías
          sb.from("subscriptions").select("plan,expires_at,trial,will_renew,family,event_at").maybeSingle(), // P66; RLS: la mía
        ]);
        if (error) throw error;
        if (follows.error) throw follows.error;
        if (cheers.error) throw cheers.error;
        if (duels.error) throw duels.error;
        if (duelAnswers.error) throw duelAnswers.error;
        if (streakPairs.error) throw streakPairs.error;
        if (subscription.error) throw subscription.error;
        profile = {
          email: account.email,
          displayName: data?.display_name ?? null,
          avatar: (data?.avatar as AvatarId | null) ?? null,
          social: { profile: data, privacy: privacySettings, inviteCode, follows: follows.data, cheers: cheers.data, duels: duels.data, duelAnswers: duelAnswers.data, streakPairs: streakPairs.data },
          subscription: subscription.data,
        };
        server = await serverEvents(supabaseRemote(sb, account.id));
      }
      const at = new Date();
      const json = JSON.stringify(buildExport({ local: log, server, account: profile, preferences: loadAnswers(), at }), null, 2);
      await save(`euskera-datos-${localDay(at)}.json`, json);
      setStatus({ text: "Tus datos están en el archivo descargado." });
    });

  const deleteAccount = () =>
    once(async () => {
      const sb = supabase();
      if (!sb) return;
      // La foto no se va en cascada: se borra antes y, si no se puede, la cuenta sigue (delete_account se negaría).
      if (account) await removePhoto(sb, account.id);
      const { error } = await sb.rpc("delete_account");
      if (error) throw error;
      // La cuenta ya no existe: pase lo que pase, se limpia este dispositivo y se vuelve a la bienvenida.
      try {
        await sb.auth.signOut({ scope: "local" }).catch(() => {});
        await wipe();
      } finally {
        forgetAnswers();
        saveReminder(null);
        void refreshReminders(); // sin hora guardada, cancela los avisos programados
        router.replace("/bienvenida");
      }
    });

  return (
    <View style={styles.list}>
      <Text variant="heading" accessibilityRole="header">Tus datos</Text>
      <Text color="textMuted">Descarga en un archivo JSON todo lo que guardamos de ti: tu progreso{account ? ", tu perfil" : ""} y tus preferencias.</Text>
      <Button testID="export" label="Descargar mis datos" variant="secondary" disabled={busy} onPress={() => void exportData()} />
      {account &&
        (!confirm ? (
          <Button testID="delete-account" label="Borrar la cuenta" variant="secondary" disabled={busy} onPress={() => setConfirm(true)} />
        ) : (
          <Card testID="delete-confirm">
            <View style={styles.list}>
              <Text>
                Se borrarán tu cuenta, tu perfil y todo tu progreso, en el servidor y en este dispositivo. No se puede deshacer.
              </Text>
              <Button testID="delete-yes" label="Sí, borrar mi cuenta" disabled={busy} onPress={() => void deleteAccount()} />
              <Button testID="delete-no" label="Cancelar" variant="secondary" disabled={busy} onPress={() => setConfirm(false)} />
            </View>
          </Card>
        ))}
      <Status id="data-status" text={status?.text ?? null} error={status?.error} />
    </View>
  );
}

/** En web descarga el archivo; en el móvil abre la hoja de compartir con el JSON. */
async function save(name: string, json: string) {
  if (Platform.OS === "web") {
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  await Share.share({ title: name, message: json });
}

const styles = StyleSheet.create({
  list: { gap: space.md },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  cell: { width: 72 },
  center: { textAlign: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  thumb: { width: 40, height: 40, borderRadius: 20, alignSelf: "center" },
});
