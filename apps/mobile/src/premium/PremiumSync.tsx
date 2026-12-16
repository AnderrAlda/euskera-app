// Al entrar con cuenta, trae el derecho premium que guardó el webhook de RevenueCat (P66) y lo deja en la caché.
// Sin fila no borra la caché: el webhook puede llegar después de la compra. Sin red, vale lo guardado.
// La caché es de una cuenta: al cambiar de cuenta o cerrar sesión se olvida (`claimEntitlement`).
import { useEffect } from "react";
import { supabase } from "../account/client";
import { useAccount } from "../account/useAccount";
import { claimEntitlement, fromRow, saveEntitlement, type SubscriptionRow } from "./entitlement";

export function PremiumSync() {
  const account = useAccount();
  const known = account.status === "signed-in" || account.status === "signed-out";
  const id = account.status === "signed-in" ? account.id : null;
  useEffect(() => {
    if (!known) return;
    claimEntitlement(id);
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
  }, [known, id]);
  return null;
}
