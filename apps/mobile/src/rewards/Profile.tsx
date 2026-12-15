// Perfil local (roadmap P38): racha, XP, puntuación de nivel con su equivalencia orientativa en MCER y logros.
// Todo sale del registro vía @euskera/core; aquí solo se pinta.
import type { Achievement } from "@euskera/core";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useAccount } from "../account/useAccount";
import { useProgress } from "../progress/ProgressProvider";
import { usePublishSummary } from "../social/usePublishSummary";
import { achievementWhat, nombres } from "../ui/nombres";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";
import { AvatarFigure } from "./avatar/AvatarFigure";
import { Bar } from "./Quests";
import { useLevel } from "./useLevel";

export function Profile() {
  const { streak, xp, achievements, avatar } = useProgress();
  const level = useLevel();
  usePublishSummary();
  return (
    <View testID="profile" style={styles.list}>
      <Card>
        <View style={styles.item}>
          <AvatarFigure testID="profile-avatar" outfit={avatar.outfit} size={140} />
          <Button testID="open-avatar" label="Cambiar tu avatar" variant="secondary" onPress={() => router.push("/avatar")} />
        </View>
      </Card>
      <Card>
        <View style={styles.item}>
          <Text testID="profile-streak">{`${nombres.racha}: ${streak} ${streak === 1 ? "día" : "días"}`}</Text>
          <Text testID="profile-xp">{`${nombres.xp}: ${xp}`}</Text>
          {level && (
            <>
              <Text testID="level-cefr" variant="heading">{`Nivel orientativo ${level.cefr}`}</Text>
              <Text testID="level-score">{`Puntuación de nivel: ${level.score}`}</Text>
              <Text color="textMuted">Es una equivalencia orientativa con el MCER, no un certificado.</Text>
            </>
          )}
        </View>
      </Card>
      <AccountCard />
      <Button testID="open-settings" label="Ajustes" variant="secondary" onPress={() => router.push("/ajustes")} />
      <Button testID="open-help" label="Ayuda y contacto" variant="secondary" onPress={() => router.push("/ayuda")} />
      <Text variant="heading" accessibilityRole="header">Logros</Text>
      {achievements.map((a) => (
        <AchievementCard key={a.id} a={a} />
      ))}
    </View>
  );
}

// Acceso a la cuenta (P41). Sin servidor configurado no se ofrece.
function AccountCard() {
  const account = useAccount();
  if (account.status === "loading" || account.status === "unavailable") return null;
  const signedIn = account.status === "signed-in";
  return (
    <Card testID="account-card">
      <View style={styles.item}>
        <Text variant="heading" accessibilityRole="header">Cuenta</Text>
        <Text testID="account-status">
          {signedIn ? `Has entrado como ${account.email}` : "Crea una cuenta para no perder tu progreso si cambias de móvil."}
        </Text>
        {signedIn && <Button testID="open-friends" label="Amigos" onPress={() => router.push("/amigos")} />}
        {signedIn && <Button testID="open-league" label={nombres.liga} variant="secondary" onPress={() => router.push("/liga")} />}
        {signedIn && <Button testID="open-duels" label={`${nombres.duelo}s`} variant="secondary" onPress={() => router.push("/duelo")} />}
        {signedIn && <Button testID="open-privacy" label="Privacidad" variant="secondary" onPress={() => router.push("/privacidad")} />}
        <Button
          testID="open-account"
          label={signedIn ? "Ver tu cuenta" : "Crear cuenta o entrar"}
          variant={signedIn ? "secondary" : "primary"}
          onPress={() => router.push("/cuenta")}
        />
      </View>
    </Card>
  );
}

function AchievementCard({ a }: { a: Achievement }) {
  const last = a.earned.at(-1);
  return (
    <Card testID={`achievement-${a.id}`}>
      <View style={styles.item}>
        <Text variant="label">{achievementWhat(a)}</Text>
        {last ? (
          <Text testID={`achievement-${a.id}-earned`} color="success">
            {"Insignias: "}
            <Text eu color="success">{a.earned.map((t) => t.name).join(", ")}</Text>
          </Text>
        ) : (
          <Text color="textMuted">Aún sin insignia</Text>
        )}
        {a.next ? (
          <>
            <Bar value={a.value} max={a.next.at} label={`${achievementWhat(a)}: hacia la siguiente insignia`} />
            <Text testID={`achievement-${a.id}-progress`} color="textMuted">{`${a.value} / ${a.next.at} para la siguiente`}</Text>
          </>
        ) : (
          <Text testID={`achievement-${a.id}-progress`} color="textMuted">{`${a.value}: todas las insignias ganadas`}</Text>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.md },
  item: { gap: space.sm },
});
