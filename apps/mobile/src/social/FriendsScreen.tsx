// Amigos (roadmap P48): las felicitaciones (P50), las rachas compartidas (P51), tu perfil público, invitar con un enlace, buscar por nombre y a quién sigues.
// Abrir el enlace de otro lleva a /amigo?c=<código> (InviteScreen).
import * as Linking from "expo-linking";
import { router } from "expo-router";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Platform, ScrollView, Share, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { supabase } from "../account/client";
import { Field } from "../account/Field";
import { useAccount } from "../account/useAccount";
import { loadAnswers, subscribe } from "../onboarding/answers";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";
import { CheerFriend, ReceivedCheers, useSentCheers } from "./Cheers";
import { ChallengeButton } from "./duel/ChallengeButton";
import { PairInviteButton, SharedStreaks, usePairs } from "./pair/SharedStreaks";
import { follow, following, myInviteCode, profile, search, setReason, unfollow } from "./api";
import { inviteLink, inviteMessage, SEARCH_MIN, type PublicProfile } from "./profile";
import { ProfileCard, profileName } from "./ProfileCard";
import { usePublishSummary } from "./usePublishSummary";

export const back = () => (router.canGoBack() ? router.back() : router.replace("/perfil"));

export function SocialFrame({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <SafeAreaView style={styles.flex}>
      <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
        <Text variant="title" accessibilityRole="header">{title}</Text>
        {children}
        <Button testID="back" label="Volver" variant="secondary" onPress={back} />
      </ScrollView>
    </SafeAreaView>
  );
}

/** Sin cuenta no hay amigos: lo dice y lleva a crearla. null si hay sesión. */
export function NeedsAccount({ status }: { status: ReturnType<typeof useAccount>["status"] }) {
  if (status === "signed-in" || status === "loading") return null;
  if (status === "unavailable") return <Text testID="friends-unavailable">Los amigos aún no están disponibles en esta versión.</Text>;
  return (
    <View style={styles.list}>
      <Text testID="friends-signed-out">Para seguir a otras personas necesitas una cuenta.</Text>
      <Button testID="open-account" label="Crear cuenta o entrar" onPress={() => router.push("/cuenta")} />
    </View>
  );
}

/** A quién sigue `me`, y seguir o dejar de seguir. */
export function useFollowing(me: string | null) {
  const [list, setList] = useState<PublicProfile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const sb = supabase();
    if (sb && me)
      following(sb, me).then(setList, () => setError("No se ha podido cargar a quién sigues. Revisa la conexión."));
  }, [me, version]);
  const toggle = async (id: string) => {
    const sb = supabase();
    if (!sb || !me) return;
    setError(null);
    try {
      await (list.some((p) => p.id === id) ? unfollow(sb, me, id) : follow(sb, id));
      setVersion((v) => v + 1);
    } catch {
      setError("No se ha podido guardar. Inténtalo de nuevo.");
    }
  };
  return { list, follows: (id: string) => list.some((p) => p.id === id), toggle, error };
}

export function FollowButton({ p, f }: { p: PublicProfile; f: ReturnType<typeof useFollowing> }) {
  const on = f.follows(p.id);
  return (
    <Button
      testID={`follow-${p.id}`}
      label={on ? "Dejar de seguir" : "Seguir"}
      accessibilityLabel={`${on ? "Dejar de seguir a" : "Seguir a"} ${profileName(p)}`}
      variant={on ? "secondary" : "primary"}
      onPress={() => f.toggle(p.id)}
    />
  );
}

export function FriendsScreen() {
  const account = useAccount();
  const me = account.status === "signed-in" ? account.id : null;
  return (
    <SocialFrame title="Amigos">
      <NeedsAccount status={account.status} />
      {me && <Friends me={me} />}
    </SocialFrame>
  );
}

function Friends({ me }: { me: string }) {
  usePublishSummary();
  const f = useFollowing(me);
  const c = useSentCheers(me);
  const pairs = usePairs(me);
  return (
    <>
      <ReceivedCheers me={me} />
      <SharedStreaks me={me} pairs={pairs} />
      <MyProfile me={me} />
      <Invite />
      <Search me={me} f={f} />
      <Text variant="heading" accessibilityRole="header">Sigues a</Text>
      {f.error && <Text testID="friends-error" color="danger" accessibilityRole="alert">{f.error}</Text>}
      {f.list.length === 0 && <Text color="textMuted">Aún no sigues a nadie. Invita a alguien o búscalo por su nombre.</Text>}
      {f.list.map((p) => (
        <ProfileCard key={p.id} p={p} testID={`friend-${p.id}`}>
          <CheerFriend p={p} c={c} />
          <ChallengeButton p={p} />
          <PairInviteButton p={p} pairs={pairs} />
          <FollowButton p={p} f={f} />
        </ProfileCard>
      ))}
    </>
  );
}

/** Lo que ven los demás, y mostrar u ocultar el motivo. */
function MyProfile({ me }: { me: string }) {
  const [mine, setMine] = useState<PublicProfile | null>(null);
  const myReason = useSyncExternalStore(subscribe, () => loadAnswers()?.reason ?? null, () => null);
  useEffect(() => {
    const sb = supabase();
    if (sb) profile(sb, me).then(setMine, () => {});
  }, [me]);
  if (!mine) return null;
  const share = async (reason: string | null) => {
    const sb = supabase();
    if (!sb) return;
    await setReason(sb, me, reason).then(() => setMine({ ...mine, reason }), () => {});
  };
  return (
    <View style={styles.list}>
      <Text variant="heading" accessibilityRole="header">Así te ven</Text>
      <ProfileCard p={mine} testID="my-profile">
        {mine.reason ? (
          <Button testID="hide-reason" label="Ocultar mi motivo" variant="secondary" onPress={() => share(null)} />
        ) : (
          myReason && <Button testID="show-reason" label="Mostrar mi motivo" variant="secondary" onPress={() => share(myReason)} />
        )}
      </ProfileCard>
    </View>
  );
}

function Invite() {
  const [link, setLink] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  useEffect(() => {
    const sb = supabase();
    if (sb) myInviteCode(sb).then(
      (code) =>
        code &&
        setLink(Platform.OS === "web" ? inviteLink(window.location.origin, code) : Linking.createURL("amigo", { queryParams: { c: code } })),
      () => {},
    );
  }, []);
  if (!link) return null;
  const send = async () => {
    try {
      await Share.share({ message: inviteMessage(link) });
    } catch {
      // En un navegador sin compartir, se copia.
      await navigator.clipboard?.writeText(inviteMessage(link)).then(() => setStatus("Invitación copiada."), () => {});
    }
  };
  return (
    <Card>
      <View style={styles.list}>
        <Text variant="heading" accessibilityRole="header">Invita a alguien</Text>
        <Text>Aprender con tu pareja, tu familia o tus compañeros es más fácil. Mándales tu enlace:</Text>
        <Text testID="invite-link" selectable color="textMuted">{link}</Text>
        <Button testID="share-invite" label="Compartir invitación" onPress={send} />
        {status && <Text aria-live="polite">{status}</Text>}
      </View>
    </Card>
  );
}

function Search({ me, f }: { me: string; f: ReturnType<typeof useFollowing> }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PublicProfile[] | null>(null);
  const [error, setError] = useState(false);
  const run = async () => {
    const sb = supabase();
    if (!sb) return;
    setError(false);
    try {
      setResults(await search(sb, me, query));
    } catch {
      setError(true);
    }
  };
  return (
    <View style={styles.list}>
      <Text variant="heading" accessibilityRole="header">Buscar por nombre</Text>
      <Field
        testID="search-input"
        accessibilityLabel="Nombre a buscar"
        value={query}
        onChangeText={(t) => (setQuery(t), setResults(null))}
        onSubmitEditing={run}
        returnKeyType="search"
        placeholder="Nombre"
      />
      <Button testID="search" label="Buscar" disabled={query.trim().length < SEARCH_MIN} onPress={run} />
      {error && <Text color="danger" accessibilityRole="alert">No se ha podido buscar. Revisa la conexión.</Text>}
      {results?.length === 0 && <Text testID="search-empty" aria-live="polite">Nadie con ese nombre.</Text>}
      {results?.map((p) => (
        <ProfileCard key={p.id} p={p} testID={`result-${p.id}`}>
          <FollowButton p={p} f={f} />
        </ProfileCard>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { padding: space.xl, gap: space.lg },
  list: { gap: space.md },
});
