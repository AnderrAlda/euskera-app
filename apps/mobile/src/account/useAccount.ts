// Estado de la cuenta para las pantallas. Se lee en un efecto: en el render estático de web no hay almacenamiento.
import { useEffect, useState } from "react";
import { accountsConfigured, supabase } from "./client";

export type Account =
  | { status: "loading" }
  | { status: "unavailable" } // esta versión no tiene servidor configurado
  | { status: "signed-out" }
  | { status: "signed-in"; id: string; email: string };

export function useAccount(): Account {
  const [account, setAccount] = useState<Account>(() => ({ status: accountsConfigured() ? "loading" : "unavailable" }));
  useEffect(() => {
    const sb = supabase();
    if (!sb) return;
    // onAuthStateChange avisa al suscribirse (INITIAL_SESSION) y en cada inicio o cierre de sesión.
    const { data } = sb.auth.onAuthStateChange((_event, session) =>
      setAccount(session ? { status: "signed-in", id: session.user.id, email: session.user.email ?? "" } : { status: "signed-out" }),
    );
    return () => data.subscription.unsubscribe();
  }, []);
  return account;
}
