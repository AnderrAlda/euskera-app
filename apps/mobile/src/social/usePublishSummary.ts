// Publica el resumen del perfil (racha, XP, nivel, insignias) cuando hay sesión y cambia (roadmap P48).
// Si falla (sin red), se reintenta la próxima vez que se abra el perfil o la pantalla de amigos.
import { useEffect, useMemo } from "react";
import { supabase } from "../account/client";
import { useAccount } from "../account/useAccount";
import { useProgress } from "../progress/ProgressProvider";
import { useLevel } from "../rewards/useLevel";
import { publishSummary } from "./api";
import { publicSummary } from "./profile";

export function usePublishSummary() {
  const account = useAccount();
  const { streak, xp, achievements } = useProgress();
  const level = useLevel();
  const summary = useMemo(() => JSON.stringify(publicSummary({ streak, xp, level, achievements })), [streak, xp, level, achievements]);
  const me = account.status === "signed-in" ? account.id : null;
  useEffect(() => {
    const sb = supabase();
    if (me && sb) publishSummary(sb, me, JSON.parse(summary)).catch(() => {});
  }, [me, summary]);
}
