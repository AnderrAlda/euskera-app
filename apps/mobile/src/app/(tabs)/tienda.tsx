import { ScrollView, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CoinPacks } from "../../premium/CoinPacks";
import { Shop } from "../../rewards/Shop";
import { Text } from "../../ui/Text";
import { space } from "../../ui/tokens";

export default function Tienda() {
  return (
    <SafeAreaView style={styles.flex} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.screen}>
        <Text variant="title" accessibilityRole="header">Tienda</Text>
        <Shop />
        <CoinPacks />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { padding: space.xl, gap: space.lg },
});
