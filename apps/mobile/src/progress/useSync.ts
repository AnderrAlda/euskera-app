// Sincroniza el registro con la cuenta mientras haya sesión (roadmap P42): al entrar, al volver la red o la app al
// primer plano, y tras cada evento nuevo. Sin servidor configurado o sin sesión no hace nada.
import type { ProgressEvent } from "@euskera/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";
import { supabase } from "../account/client";
import type { Db } from "./log";
import { createSyncer, syncOnce, type Remote } from "./sync";

function supabaseRemote(sb: SupabaseClient, user: string): Remote {
  const table = () => sb.from("progress_events");
  return {
    async push(rows) {
      // Solo insert: los permisos no dejan actualizar, así que un repetido se ignora (ON CONFLICT DO NOTHING).
      const { error } = await table().upsert(
        rows.map((r) => ({ ...r, user_id: user })),
        { onConflict: "user_id,id", ignoreDuplicates: true },
      );
      if (error) throw error;
    },
    async pull(since, offset, limit) {
      let query = table().select("id,day,at,type,body,received_at").eq("user_id", user);
      if (since) query = query.gte("received_at", since);
      const { data, error } = await query.order("received_at").order("id").range(offset, offset + limit - 1);
      if (error) throw error;
      return data;
    },
  };
}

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
      const remote = supabaseRemote(sb, user);
      const syncer = createSyncer(async () => {
        const fresh = await syncOnce(db, user!, remote);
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
