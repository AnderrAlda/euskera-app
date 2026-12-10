// La tabla public.progress_events como Remote de la sincronización (roadmap P42). Sin dependencias de React Native:
// la prueba en vivo (remote.live.test.ts) la usa desde Node.
import type { SupabaseClient } from "@supabase/supabase-js";
import { Rejected, type Remote } from "./sync";

// Clases de error de Postgres 22 (dato no válido) y 23 (restricción, p. ej. un check): la fila no entrará nunca.
const rejected = (code: string | undefined) => /^2[23]/.test(code ?? "");

export function supabaseRemote(sb: SupabaseClient, user: string): Remote {
  const table = () => sb.from("progress_events");
  return {
    async push(rows) {
      // Solo insert: los permisos no dejan actualizar, así que un repetido se ignora (ON CONFLICT DO NOTHING).
      const { error } = await table().upsert(
        rows.map((r) => ({ ...r, user_id: user })),
        { onConflict: "user_id,id", ignoreDuplicates: true },
      );
      if (error) throw rejected(error.code) ? new Rejected(error.message) : error;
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
