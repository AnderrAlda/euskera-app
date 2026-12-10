// La tarjeta del perfil público de un usuario (roadmap P48): lo mismo que ven sus amigos.
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { AVATARS } from "../account/data";
import { REASON_OPTIONS } from "../onboarding/OnboardingScreen";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";
import type { PublicProfile } from "./profile";

export const profileName = (p: PublicProfile) => p.display_name ?? "Sin nombre";

export function ProfileCard({ p, testID, children }: { p: PublicProfile; testID?: string; children?: ReactNode }) {
  const avatar = AVATARS.find((a) => a.id === p.avatar);
  const reason = REASON_OPTIONS.find((r) => r.value === p.reason);
  return (
    <Card testID={testID}>
      <View style={styles.item}>
        <View style={styles.row}>
          {avatar && <Text variant="title" accessibilityLabel={avatar.label}>{avatar.emoji}</Text>}
          <Text variant="heading" accessibilityRole="header">{profileName(p)}</Text>
        </View>
        <Text testID={testID && `${testID}-stats`}>{`Racha: ${p.streak} ${p.streak === 1 ? "día" : "días"} · XP: ${p.xp}`}</Text>
        {p.cefr && <Text>{`Nivel orientativo ${p.cefr} · puntuación ${p.level_score ?? 0}`}</Text>}
        {p.badges.length > 0 && (
          <Text color="success">
            {"Insignias: "}
            <Text eu color="success">{p.badges.join(", ")}</Text>
          </Text>
        )}
        {reason && <Text color="textMuted">{`Aprende euskera por: ${reason.title}`}</Text>}
        {children}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  item: { gap: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
});
