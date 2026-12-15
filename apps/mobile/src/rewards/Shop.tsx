// La tienda (roadmap P35): saldo, vidas e inventario derivados del registro, y un gasto por compra.
// La usan la pestaña «Tienda» y la lección sin vidas, que la ofrece para recuperarlas sin salir.
import { buy, maxShields, RULES, SHOP, shopBlock, type ShopBlock, type ShopItem } from "@euskera/core";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useProgress } from "../progress/ProgressProvider";
import { coinsText } from "./Chest";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";
import { cuenta, nombres } from "../ui/nombres";

const ITEMS: Record<ShopItem, { name: string; what: string }> = {
  lives_refill: { name: `Recargar ${nombres.vidas}`, what: `Vuelves a tener ${cuenta.vidas(RULES.MAX_LIVES)}.` },
  shield: { name: nombres.protectorDeRacha, what: `Guarda tu ${nombres.racha} un día que no practiques.` },
  xp_boost: { name: `Potenciador de ${nombres.xp}`, what: `${nombres.xp} dobles durante ${RULES.BOOST_MS / 60_000} minutos.` },
  streak_repair: { name: `Recuperar tu ${nombres.racha}`, what: `Recupera tu ${nombres.racha} si lo cortaste hace poco.` },
};

const BLOCKED = (streak: number): Record<Exclude<ShopBlock, "coins">, string> => ({
  full: `Ya tienes todas las ${nombres.vidas}.`,
  max: `Ya tienes ${maxShields(streak)} ${nombres.protectorDeRacha}, el máximo.`,
  active: "Ya tienes uno activo.",
});

export function Shop() {
  const progress = useProgress();
  const [bought, setBought] = useState<ShopItem | null>(null);
  // Cerrojo síncrono: un doble toque no debe registrar dos gastos.
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);

  async function purchase(item: ShopItem) {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      await progress.record(buy(item));
      setBought(item);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return (
    <View testID="shop" style={styles.shop}>
      <View
        style={styles.wallet}
        accessible
        accessibilityLabel={`${coinsText(progress.coins)}, ${cuenta.vidas(progress.lives)}, ${progress.shields} ${nombres.protectorDeRacha}`}
      >
        <Text testID="coins" variant="heading">{coinsText(progress.coins)}</Text>
        <Text testID="shop-lives" accessibilityLabel={cuenta.vidas(progress.lives)}>{`♥ ${progress.lives}`}</Text>
        <Text testID="shields" color="textMuted">{`${nombres.protectorDeRacha}: ${progress.shields}`}</Text>
      </View>
      {SHOP.map(({ item, price }) => {
        const block = shopBlock(progress, item);
        const why = block && (block === "coins" ? `Te faltan ${coinsText(price - progress.coins)}.` : BLOCKED(progress.streak)[block]);
        return (
          <Card key={item} testID={`item-${item}`}>
            <View style={styles.item}>
              <Text variant="label" accessibilityRole="header">{ITEMS[item].name}</Text>
              <Text>{ITEMS[item].what}</Text>
              {why && <Text testID={`blocked-${item}`} color="textMuted">{why}</Text>}
              <Button
                testID={`buy-${item}`}
                label={`Comprar por ${coinsText(price)}`}
                accessibilityLabel={`${ITEMS[item].name}: comprar por ${coinsText(price)}.${why ? ` ${why}` : ""}`}
                disabled={block !== null || saving}
                onPress={() => purchase(item)}
              />
            </View>
          </Card>
        );
      })}
      {/* Región viva siempre montada: el lector anuncia la compra cuando entra. */}
      <View accessibilityLiveRegion="polite" aria-live="polite">
        {bought && <Text testID="bought" color="success">{`Comprado: ${ITEMS[bought].name}.`}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shop: { gap: space.md },
  wallet: { gap: space.xs },
  item: { gap: space.sm },
});
