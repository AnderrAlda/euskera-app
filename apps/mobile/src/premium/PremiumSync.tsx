// Al entrar con cuenta, trae el derecho premium que guardó el webhook de RevenueCat (P66) y lo deja en la caché.
// Sin fila no borra la caché: el webhook puede llegar después de la compra. Sin red, vale lo guardado.
import { useEffect } from "react";
import { supabase } from "../account/client";
import { useAccount } from "../account/useAccount";
import { fromRow, saveEntitlement, type SubscriptionRow } from "./entitlement";

export function PremiumSync() {
  const account = useAccount();
  const id = account.status === "signed-in" ? account.id : null;
  useEffect(() => {
    const sb = id && supabase();
    if (!sb) return;
    let live = true;
    void sb
      .from("subscriptions")
      .select("plan,expires_at,trial,will_renew,family")
      .maybeSingle<SubscriptionRow>()
      .then(({ data }) => {
        if (live && data) saveEntitlement(fromRow(data));
      });
    return () => {
      live = false;
    };
  }, [id]);
  return null;
}
