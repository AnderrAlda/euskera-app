// Paquetes de monedas (P68): se pagan con dinero en la tienda del móvil y la compra entra en el registro como un evento
// `coin_purchase`, que `derive` suma al saldo. El precio lo pone la tienda; cuántas monedas da, el catálogo de core.
import { COIN_PACKS, coinPurchase } from "@euskera/core";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useProgress } from "../progress/ProgressProvider";
import { coinsText } from "../rewards/Chest";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { nombres } from "../ui/nombres";
import { space } from "../ui/tokens";
import { purchaseStore } from "./purchase";
import type { CoinOffer } from "./store";

const packOf = (o: CoinOffer) => COIN_PACKS.find((p) => p.id === o.pack);

export function CoinPacks() {
  const store = purchaseStore();
  const progress = useProgress();
  const [offers, setOffers] = useState<CoinOffer[] | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Una compra ya cobrada que no se pudo guardar: se reintenta con la misma transacción, que solo cuenta una vez.
  const [unsaved, setUnsaved] = useState<{ offer: CoinOffer; transaction: string } | null>(null);
  // Cerrojo síncrono: un doble toque no debe cobrar dos veces.
  const pending = useRef(false);

  useEffect(() => {
    let live = true;
    store
      ?.coinOffers()
      .then((o) => live && setOffers(o.filter(packOf)))
      .catch(() => live && setOffers([]));
    return () => {
      live = false;
    };
  }, [store]);

  if (!store || !offers?.length) return null;

  async function save(offer: CoinOffer, transaction: string) {
    try {
      await progress.record(coinPurchase(offer.pack, transaction));
      setUnsaved(null);
      setStatus(`Comprado: ${coinsText(packOf(offer)!.coins)}.`);
    } catch {
      setUnsaved({ offer, transaction });
      setStatus("La compra está pagada, pero no se ha podido guardar. Pulsa «Guardar la compra».");
    }
  }

  async function run(action: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      await action();
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const buy = (o: CoinOffer) =>
    run(async () => {
      const transaction = await store!.buyCoins(o).catch(() => undefined);
      if (transaction === undefined) setStatus("No se ha podido completar. No se te ha cobrado nada; prueba otra vez.");
      else if (!transaction) setStatus("Compra cancelada. No se te ha cobrado nada.");
      else await save(o, transaction);
    });

  return (
    <View testID="coin-packs" style={styles.packs}>
      <Text variant="heading" accessibilityRole="header">{`Comprar ${nombres.moneda}`}</Text>
      {store.sandbox && <Text color="textMuted" testID="coin-sandbox">Tienda de pruebas: los precios son de ejemplo y no se cobra nada.</Text>}
      {offers.map((o) => {
        const { coins, bonus } = packOf(o)!;
        return (
          <Card key={o.pack} testID={`pack-${o.pack}`}>
            <View style={styles.pack}>
              <Text variant="label">{coinsText(coins)}</Text>
              {bonus > 0 && <Text color="textMuted">{`Incluye ${coinsText(bonus)} de regalo.`}</Text>}
              <Button
                testID={`buy-${o.pack}`}
                label={`Comprar por ${o.price}`}
                accessibilityLabel={`${coinsText(coins)}: comprar por ${o.price}`}
                variant="secondary"
                disabled={busy || unsaved !== null}
                onPress={() => void buy(o)}
              />
            </View>
          </Card>
        );
      })}
      <View accessibilityLiveRegion="polite" aria-live="polite">
        {status && <Text testID="coin-status">{status}</Text>}
      </View>
      {unsaved && (
        <Button testID="coin-save" label="Guardar la compra" disabled={busy} onPress={() => void run(() => save(unsaved.offer, unsaved.transaction))} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  packs: { gap: space.md },
  pack: { gap: space.sm },
});
