// Cliente de Supabase para la cuenta (roadmap P41). Sin EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY
// no hay cuentas: la app sigue entera con el registro local de eventos (ADR 0005).
// La sesión se guarda en localStorage: en nativo lo instala expo-sqlite (app/_layout.tsx) y en web es el del
// navegador. Es la configuración de la guía de Supabase para Expo.
import { createClient, processLock, type SupabaseClient } from "@supabase/supabase-js";
import { AppState, Platform } from "react-native";
import { deviceStorage } from "../device";

let client: SupabaseClient | null | undefined;

/** Si esta versión trae servidor de cuentas. Son constantes de compilación: vale también en el render estático. */
export const accountsConfigured = () =>
  Boolean(process.env.EXPO_PUBLIC_SUPABASE_URL && process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);

export function supabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  const storage = deviceStorage();
  client =
    url && key
      ? createClient(url.replace(/\/+$/, ""), key, {
          // Si el navegador niega el almacenamiento, el cliente guarda la sesión en memoria.
          auth: {
            ...(storage && { storage }),
            autoRefreshToken: true,
            persistSession: true, detectSessionInUrl: false,
            // En web vale el cerrojo por defecto, que coordina las pestañas; en nativo, el de un solo proceso.
            ...(Platform.OS !== "web" && { lock: processLock }),
          },
        })
      : null;
  // En nativo el refresco del token solo corre con la app en primer plano (en web ya lo hace el cliente).
  if (client && Platform.OS !== "web") {
    const auth = client.auth;
    AppState.addEventListener("change", (state) => (state === "active" ? auth.startAutoRefresh() : auth.stopAutoRefresh()));
  }
  return client;
}
