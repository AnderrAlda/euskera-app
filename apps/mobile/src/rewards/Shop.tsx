// La tienda (roadmap P35): saldo, vidas e inventario derivados del registro, y un gasto por compra.
// La usan la pestaña «Tienda» y la lección sin vidas, que la ofrece para recuperarlas sin salir.
import { buy, RULES, SHOP, shopBlock, type ShopBlock, type ShopItem } from "@euskera/core";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useProgress } from "../progress/ProgressProvider";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";

const ITEMS: Record<ShopItem, { name: string; what: string }> = {
  lives_refill: { name: "Recargar vidas", what: `Vuelves a tener ${RULES.MAX_LIVES} vidas.` },
  shield: { name: "Protector de racha", what: "Guarda tu racha un día que no practiques." },
  xp_boost: { name: "Potenciador de XP", what: `XP doble durante ${RULES.BOOST_MS / 60_000} minutos.` },
  streak_repair: { name: "Recuperar la racha", what: "Recupera una racha perdida hace poco." },
};

const BLOCKED: Record<Exclude<ShopBlock, "coins">, string> = {
  full: "Ya tienes todas las vidas.",
  max: `Ya tienes ${RULES.MAX_SHIELDS} protectores, el máximo.`,
  active: "Ya tienes uno activo.",
};

const coinsText = (n: number) => `${n} ${n === 1 ? "moneda" : "monedas"}`;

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
        accessibilityLabel={`${coinsText(progress.coins)}, ${progress.lives} vidas, ${progress.shields} protectores`}
      >
        <Text testID="coins" variant="heading">{coinsText(progress.coins)}</Text>
        <Text testID="shop-lives" accessibilityLabel={`${progress.lives} vidas`}>{`♥ ${progress.lives}`}</Text>
        <Text testID="shields" color="textMuted">{`Protectores: ${progress.shields}`}</Text>
      </View>
      {SHOP.map(({ item, price }) => {
        const block = shopBlock(progress, item);
        const why = block && (block === "coins" ? `Te faltan ${coinsText(price - progress.coins)}.` : BLOCKED[block]);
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
        {bought && <Text testID="bought" color="success">{`Comprado: ${ITEMS[bought].name.toLowerCase()}.`}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shop: { gap: space.md },
  wallet: { gap: space.xs },
  item: { gap: space.sm },
});
