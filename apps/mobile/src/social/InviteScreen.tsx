// Abrir el enlace de invitación de alguien (roadmap P48): su perfil público y seguirle.
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { supabase } from "../account/client";
import { useAccount } from "../account/useAccount";
import { Button } from "../ui/Button";
import { Text } from "../ui/Text";
import { byInvite } from "./api";
import { FollowButton, NeedsAccount, SocialFrame, useFollowing } from "./FriendsScreen";
import { ProfileCard, profileName } from "./ProfileCard";
import type { PublicProfile } from "./profile";

export function InviteScreen() {
  const { c } = useLocalSearchParams<{ c?: string }>();
  const account = useAccount();
  const me = account.status === "signed-in" ? account.id : null;
  return (
    <SocialFrame title="Invitación">
      <NeedsAccount status={account.status} />
      {me && <Invited me={me} code={c ?? ""} />}
    </SocialFrame>
  );
}

function Invited({ me, code }: { me: string; code: string }) {
  const [p, setP] = useState<PublicProfile | null | "error" | undefined>(undefined);
  const f = useFollowing(me);
  useEffect(() => {
    const sb = supabase();
    if (sb) byInvite(sb, code).then(setP, () => setP("error"));
  }, [code]);
  if (p === undefined) return null;
  if (p === "error") return <Text color="danger" accessibilityRole="alert">No se ha podido abrir la invitación. Revisa la conexión.</Text>;
  if (p === null) return <Text testID="invite-missing">Este enlace de invitación no existe o ya no vale.</Text>;
  return (
    <>
      <Text testID="invite-title">{p.id === me ? "Este es tu propio enlace." : `${profileName(p)} te invita a aprender juntos.`}</Text>
      <ProfileCard p={p} testID="invited-profile">
        {p.id !== me && <FollowButton p={p} f={f} />}
      </ProfileCard>
      {f.error && <Text color="danger" accessibilityRole="alert">{f.error}</Text>}
      <Button testID="open-friends" label="Ver tus amigos" variant="secondary" onPress={() => router.replace("/amigos")} />
    </>
  );
}
