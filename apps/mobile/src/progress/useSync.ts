// Sincroniza el registro con la cuenta mientras haya sesión (roadmap P42): al entrar, al volver la red o la app al
// primer plano, y tras cada evento nuevo. Sin servidor configurado o sin sesión no hace nada.
import type { ProgressEvent } from "@euskera/core";
import { useCallback, useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";
import { supabase } from "../account/client";
import type { Db } from "./log";
import { supabaseRemote } from "./remote";
import { createSyncer, syncOnce } from "./sync";

/** Devuelve `kick`, que pide una ronda de sincronización. `ready`: el registro ya está cargado en memoria. */
export function useSync(db: Db, ready: boolean, onPulled: (events: ProgressEvent[]) => void): () => void {
  const kick = useRef(() => {});
  const pulled = useRef(onPulled);
  useEffect(() => {
    pulled.current = onPulled;
  });

  useEffect(() => {
    const sb = ready ? supabase() : null;
    if (!sb) return;
    let user: string | undefined;
    let stop = () => {};
    const { data } = sb.auth.onAuthStateChange((_event, session) => {
      if (session?.user.id === user) return; // refresco del token: la misma cuenta
      stop();
      kick.current = () => {};
      user = session?.user.id;
      if (!user) return;
      const account = user;
      const remote = supabaseRemote(sb, account);
      const syncer = createSyncer(async () => {
        const fresh = await syncOnce(db, account, remote);
        if (fresh.length) pulled.current(fresh);
      });
      stop = syncer.stop;
      kick.current = syncer.kick;
      // Supabase pide no llamar al cliente dentro de este aviso: se bloquearía con su cerrojo.
      setTimeout(syncer.kick, 0);
    });
    const wake = () => kick.current();
    const appState = AppState.addEventListener("change", (state) => state === "active" && wake());
    if (Platform.OS === "web") window.addEventListener("online", wake);
    return () => {
      data.subscription.unsubscribe();
      stop();
      kick.current = () => {};
      appState.remove();
      if (Platform.OS === "web") window.removeEventListener("online", wake);
    };
  }, [db, ready]);

  return useCallback(() => kick.current(), []);
}
