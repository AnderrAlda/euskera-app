// Los planes (P66): Urrats Plus y Urrats Hizketa, cada uno al mes, al año y, Plus, en familia. Sin trucos: qué da cada
// plan, qué es gratis siempre, cuándo se cobra la prueba y cómo se cancela, todo a la vista antes de pulsar.
import { activePlan, PLAN_FEATURES, type PaidPlan } from "@euskera/core";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { SocialFrame } from "../social/FriendsScreen";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { nombres } from "../ui/nombres";
import { space } from "../ui/tokens";
import { saveEntitlement, useEntitlement } from "./entitlement";
import { purchaseStore } from "./purchase";
import { offerTerms, type Offer } from "./store";

export const PLAN_NAMES: Record<PaidPlan, string> = { premium: nombres.premium, premium_ia: nombres.premiumIa };

const FEATURE_TEXT: Record<keyof (typeof PLAN_FEATURES)["free"], string> = {
  unlimitedLives: `${nombres.vidas} sin límite`,
  noAds: "Sin anuncios",
  unlimitedPractice: "Práctica sin límite",
  aiConversation: "Conversación hablada con un personaje, con IA",
  aiCall: "Llamada con un personaje",
};
const features = (plan: PaidPlan) => (Object.keys(FEATURE_TEXT) as (keyof typeof FEATURE_TEXT)[]).filter((f) => PLAN_FEATURES[plan][f]).map((f) => FEATURE_TEXT[f]);

const offerName = (o: Offer) => (o.family ? "En familia, al año" : o.period === "month" ? "Al mes" : "Al año");
const longDate = (iso: string) => new Date(iso).toLocaleDateString("es", { day: "numeric", month: "long", year: "numeric" });

export function PremiumScreen() {
  const store = purchaseStore();
  const ent = useEntitlement();
  const [now] = useState(Date.now);
  const plan = activePlan(ent, now);
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);

  useEffect(() => {
    let live = true;
    store
      ?.offers()
      .then((o) => live && setOffers(o))
      .catch(() => live && setOffers([]));
    return () => {
      live = false;
    };
  }, [store]);

  const run = async (action: () => Promise<string>) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      setStatus(await action());
    } catch {
      setStatus("No se ha podido completar. No se te ha cobrado nada; prueba otra vez.");
    }
    pending.current = false;
    setBusy(false);
  };
  const buy = (o: Offer) =>
    run(async () => {
      const got = await store!.buy(o);
      if (!got) return "Compra cancelada. No se te ha cobrado nada.";
      saveEntitlement(got);
      return `Ya tienes ${PLAN_NAMES[got.plan]}.`;
    });
  const restore = () =>
    run(async () => {
      const got = await store!.restore();
      if (!got) return "No hay compras que restaurar con esta cuenta de la tienda.";
      saveEntitlement(got);
      return `Restaurado: tienes ${PLAN_NAMES[got.plan]}.`;
    });

  return (
    <SocialFrame title="Planes">
      {plan !== "free" && ent && (
        <Card testID="premium-active">
          <Text variant="heading" accessibilityRole="header">{`Tienes ${PLAN_NAMES[plan]}${ent.family ? " en familia" : ""}`}</Text>
          <Text>
            {ent.expiresAt === null
              ? "Sin fecha de fin."
              : `${ent.trial ? "Prueba gratuita hasta" : "Hasta"} el ${longDate(ent.expiresAt)}. ${ent.willRenew ? "Se renueva sola si no cancelas." : "No se renovará."}`}
          </Text>
        </Card>
      )}
      {status && (
        <Text testID="premium-status" accessibilityLiveRegion="polite" aria-live="polite">
          {status}
        </Text>
      )}
      <Text testID="premium-free">Gratis siempre: todas las lecciones del curso y la explicación de cada error.</Text>
      {!store && <Text testID="premium-unavailable">Las compras aún no están disponibles en esta versión.</Text>}
      {store?.sandbox && <Text color="textMuted" testID="premium-sandbox">Tienda de pruebas: los precios son de ejemplo y no se cobra nada.</Text>}
      {(["premium", "premium_ia"] as const).map((p) => (
        <Card key={p} testID={`plan-${p}`}>
          <Text variant="heading" accessibilityRole="header">{PLAN_NAMES[p]}</Text>
          {features(p).map((f) => (
            <Text key={f}>{`· ${f}`}</Text>
          ))}
          {offers
            ?.filter((o) => o.plan === p)
            .map((o) => (
              <View key={o.id} style={styles.offer}>
                <Text variant="label">{offerName(o)}</Text>
                <Text testID={`terms-${o.id}`} color="textMuted">{offerTerms(o, now)}</Text>
                <Button
                  testID={`buy-${o.id}`}
                  label={o.trialDays ? `Empezar ${o.trialDays} días gratis` : `Suscribirme por ${o.price}`}
                  accessibilityLabel={`${o.trialDays ? `Empezar ${o.trialDays} días gratis y luego ${o.price}` : `Suscribirme por ${o.price}`}: ${PLAN_NAMES[p]}, ${offerName(o).toLowerCase()}`}
                  variant={o.trialDays ? "primary" : "secondary"}
                  disabled={busy || plan === p}
                  onPress={() => void buy(o)}
                />
              </View>
            ))}
        </Card>
      ))}
      <Card testID="premium-cancel">
        <Text variant="heading" accessibilityRole="header">Cancelar cuando quieras</Text>
        <Text>
          En el iPhone: Ajustes, tu nombre, Suscripciones. En Android: Google Play, tu perfil, Pagos y suscripciones. Si cancelas durante la
          prueba no se cobra nada; si ya pagaste, sigues con el plan hasta el final del periodo pagado.
        </Text>
        <Text>{`En familia, el plan lo comparten hasta 6 personas de tu grupo familiar de la tienda, cada una con su cuenta y su ${nombres.racha}.`}</Text>
      </Card>
      {store && <Button testID="premium-restore" variant="secondary" label="Restaurar compras" disabled={busy} onPress={() => void restore()} />}
    </SocialFrame>
  );
}

const styles = StyleSheet.create({ offer: { gap: space.xs, marginTop: space.sm } });
