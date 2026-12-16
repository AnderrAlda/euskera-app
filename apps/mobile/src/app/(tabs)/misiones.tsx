import { ScrollView, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Quests } from "../../rewards/Quests";
import { Text } from "../../ui/Text";
import { space } from "../../ui/tokens";

export default function Misiones() {
  return (
    <SafeAreaView style={styles.flex} edges={["top"]}>
      {/* Sin botones dentro: en web, la zona con scroll tiene que poder recibir el foco para moverla con el teclado. */}
      <ScrollView focusable contentContainerStyle={styles.screen}>
        <Text variant="title" accessibilityRole="header">Misiones</Text>
        <Quests />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { padding: space.xl, gap: space.lg },
});
