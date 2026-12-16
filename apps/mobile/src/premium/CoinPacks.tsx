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

const packOf = (o: CoinOffer) => COIN_PACKS.find((p) => p.id === o.pack)!;

export function CoinPacks() {
  const store = purchaseStore();
  const progress = useProgress();
  const [offers, setOffers] = useState<CoinOffer[] | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Cerrojo síncrono: un doble toque no debe cobrar dos veces.
  const pending = useRef(false);

  useEffect(() => {
    let live = true;
    store
      ?.coinOffers()
      .then((o) => live && setOffers(o))
      .catch(() => live && setOffers([]));
    return () => {
      live = false;
    };
  }, [store]);

  if (!store || !offers?.length) return null;

  async function buy(o: CoinOffer) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      const transaction = await store!.buyCoins(o);
      if (!transaction) setStatus("Compra cancelada. No se te ha cobrado nada.");
      else {
        await progress.record(coinPurchase(o.pack, transaction));
        setStatus(`Comprado: ${coinsText(packOf(o).coins)}.`);
      }
    } catch {
      setStatus("No se ha podido completar. Prueba otra vez.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <View testID="coin-packs" style={styles.packs}>
      <Text variant="heading" accessibilityRole="header">{`Comprar ${nombres.moneda}`}</Text>
      {store.sandbox && <Text color="textMuted" testID="coin-sandbox">Tienda de pruebas: los precios son de ejemplo y no se cobra nada.</Text>}
      {offers.map((o) => {
        const { coins, bonus } = packOf(o);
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
                disabled={busy}
                onPress={() => void buy(o)}
              />
            </View>
          </Card>
        );
      })}
      <View accessibilityLiveRegion="polite" aria-live="polite">
        {status && <Text testID="coin-status">{status}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  packs: { gap: space.md },
  pack: { gap: space.sm },
});
