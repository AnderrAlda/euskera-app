// Retar a un duelo (roadmap P52) a alguien a quien sigues, desde Amigos.
import { router } from "expo-router";
import { useState } from "react";
import { supabase } from "../../account/client";
import { usePack } from "../../course/updates";
import { Button } from "../../ui/Button";
import { nombres } from "../../ui/nombres";
import { Text } from "../../ui/Text";
import type { PublicProfile } from "../profile";
import { profileName } from "../ProfileCard";
import { challenge } from "./api";
import { duelQuestions } from "./duel";

export function ChallengeButton({ p }: { p: PublicProfile }) {
  const pack = usePack();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!pack) return null;
  const go = async () => {
    const sb = supabase();
    if (!sb || busy) return;
    setBusy(true);
    setError(null);
    try {
      router.push(`/duelo?d=${await challenge(sb, p.id, duelQuestions(pack))}`);
    } catch (e) {
      // 23505: ya hay un reto pendiente con esta persona.
      setError((e as { code?: string }).code === "23505" ? "Ya tienes un reto pendiente con esta persona: míralo en Duelos." : "No se ha podido mandar el reto. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button testID={`challenge-${p.id}`} label={`Retar a un ${nombres.duelo.toLowerCase()}`} accessibilityLabel={`Retar a ${profileName(p)} a un duelo`} variant="secondary" disabled={busy} onPress={go} />
      {error && <Text color="danger" accessibilityRole="alert">{error}</Text>}
    </>
  );
}
