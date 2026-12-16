// /conversacion?c=<id> (P57): conversación guiada con un personaje (`extra/dialogue/Chat`). Es práctica libre:
// no registra eventos ni cuesta vidas.
import { router, useLocalSearchParams } from "expo-router";
import { StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { usePinnedPack } from "../course/updates";
import { Chat } from "../extra/dialogue/Chat";
import { Button } from "../ui/Button";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";

const back = () => (router.canGoBack() ? router.back() : router.replace("/practica"));

export default function Conversacion() {
  const { c } = useLocalSearchParams<{ c?: string }>();
  const pack = usePinnedPack();
  const conv = pack?.conversations.find((x) => x.id === c);
  if (!pack) return null;
  if (!conv) {
    return (
      <SafeAreaView style={styles.center}>
        <Text testID="talk-missing" variant="heading" accessibilityRole="alert">Esta conversación no existe.</Text>
        <Button testID="talk-back" variant="secondary" label="Volver" onPress={back} />
      </SafeAreaView>
    );
  }
  return <Chat key={`${pack.version}/${conv.id}`} pack={pack} conv={conv} onLeave={back} />;
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", gap: space.lg, padding: space.xl },
});
