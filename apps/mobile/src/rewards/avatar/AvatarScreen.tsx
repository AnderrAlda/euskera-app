// Editor del avatar (P39): elegir qué lleva en cada hueco y comprar prendas con moneda.
// Lo que se tiene y lo que se lleva sale del registro (`derive().avatar`); cada cambio es un evento `outfit`.
import { AVATAR_PIECES, buyPiece, wear, type AvatarPieceId, type AvatarSlot, type Outfit } from "@euskera/core";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useProgress } from "../../progress/ProgressProvider";
import { SocialFrame } from "../../social/FriendsScreen";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { cuenta, nombres } from "../../ui/nombres";
import { Text } from "../../ui/Text";
import { space } from "../../ui/tokens";
import { coinsText } from "../Chest";
import { AvatarFigure } from "./AvatarFigure";
import { PIECES, SLOTS } from "./pieces";

export function AvatarScreen() {
  const progress = useProgress();
  const { owned, outfit } = progress.avatar;
  const [said, setSaid] = useState<string | null>(null);
  // Cerrojo síncrono: un doble toque no registra dos compras.
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  // Lo último que se escribió: dos cambios seguidos, antes de que llegue el estado derivado, no se pisan.
  const latest = useRef(outfit);
  useEffect(() => {
    latest.current = outfit;
  }, [outfit]);

  async function run(task: () => Promise<void>) {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      await task();
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  const put = (slot: AvatarSlot, id: string | null, name: string) =>
    run(async () => {
      if (latest.current[slot] === id) return;
      const next = { ...latest.current, [slot]: id } as Outfit;
      await progress.record(wear(next));
      latest.current = next;
      setSaid(`Ahora llevas: ${name}.`);
    });
  const purchase = (id: AvatarPieceId) =>
    run(async () => {
      await progress.record(buyPiece(id));
      setSaid(`Comprado: ${PIECES[id].eu}. Tócalo para ponértelo.`);
    });

  return (
    <SocialFrame title="Tu avatar">
      <AvatarFigure testID="avatar-preview" outfit={outfit} size={180} />
      <Text testID="avatar-coins" variant="heading" accessibilityLabel={`${nombres.moneda}: ${cuenta.moneda(progress.coins)}`}>
        {coinsText(progress.coins)}
      </Text>
      {/* Región viva siempre montada: el lector anuncia el cambio o la compra. */}
      <View accessibilityLiveRegion="polite" aria-live="polite">
        {said && <Text testID="avatar-said" color="success">{said}</Text>}
      </View>
      {SLOTS.map(({ slot, title, none }) => (
        <View key={slot} style={styles.group} role="radiogroup" aria-label={title}>
          <Text variant="heading" accessibilityRole="header">{title}</Text>
          {none && (
            <Card testID={`wear-${slot}-none`} selected={outfit[slot] === null} onPress={() => put(slot, null, none.toLowerCase())}>
              <Text>{none}</Text>
            </Card>
          )}
          {AVATAR_PIECES.filter((p) => p.slot === slot).map((p) => {
            const name = PIECES[p.id];
            const label = (
              <View style={styles.piece}>
                <Text variant="label" eu>{name.eu}</Text>
                <Text color="textMuted">{name.es}</Text>
              </View>
            );
            if (owned.has(p.id))
              return (
                <Card key={p.id} testID={`wear-${p.id}`} selected={outfit[slot] === p.id} onPress={() => put(slot, p.id, name.eu)}>
                  {label}
                </Card>
              );
            const short = p.price > progress.coins;
            return (
              <Card key={p.id} testID={`piece-${p.id}`}>
                <View style={styles.piece}>
                  {label}
                  {short && <Text color="textMuted">{`Te faltan ${coinsText(p.price - progress.coins)}.`}</Text>}
                  <Button
                    testID={`buy-${p.id}`}
                    label={`Comprar por ${coinsText(p.price)}`}
                    accessibilityLabel={`${name.eu}, ${name.es}: comprar por ${coinsText(p.price)}.`}
                    disabled={short || saving}
                    onPress={() => purchase(p.id)}
                  />
                </View>
              </Card>
            );
          })}
        </View>
      ))}
    </SocialFrame>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.sm },
  piece: { gap: space.xs },
});
