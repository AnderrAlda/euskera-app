import { ScrollView, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Profile } from "../../rewards/Profile";
import { Text } from "../../ui/Text";
import { space } from "../../ui/tokens";

export default function Perfil() {
  return (
    <SafeAreaView style={styles.flex} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.screen}>
        <Text variant="title" accessibilityRole="header">Perfil</Text>
        <Profile />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { padding: space.xl, gap: space.lg },
});
