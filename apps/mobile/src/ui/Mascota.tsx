// Mascota provisional: una figura neutra hasta que P11 aplique la marca elegida (Pottok, Triku o Beltxi).
// Solo cambia este dibujo; quien la usa no depende de su forma.
import { StyleSheet, View } from "react-native";
import { nombres } from "./nombres";
import { useTheme } from "./theme";

export function Mascota({ size = 120 }: { size?: number }) {
  const { colors } = useTheme();
  const eye = size * 0.12;
  return (
    <View
      testID="mascota"
      accessible
      accessibilityRole="image"
      accessibilityLabel={nombres.mascota}
      style={[styles.body, { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.primary }]}
    >
      <View style={[styles.eyes, { gap: size * 0.18, marginTop: -size * 0.08 }]}>
        <View style={{ width: eye, height: eye, borderRadius: eye / 2, backgroundColor: colors.onPrimary }} />
        <View style={{ width: eye, height: eye, borderRadius: eye / 2, backgroundColor: colors.onPrimary }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { alignItems: "center", justifyContent: "center", alignSelf: "center" },
  eyes: { flexDirection: "row" },
});
