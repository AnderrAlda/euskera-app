import { StyleSheet, View } from "react-native";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";

/** Enunciado común: la instrucción en castellano y la frase de partida en su idioma. */
export function Prompt({ instruction, text, eu }: { instruction: string; text: string; eu: boolean }) {
  return (
    <View style={styles.prompt}>
      <Text variant="label" color="textMuted">{instruction}</Text>
      <Text testID="prompt" variant="title" eu={eu} accessibilityRole="header">{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({ prompt: { gap: space.sm } });
