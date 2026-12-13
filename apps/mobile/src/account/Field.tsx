import { StyleSheet, TextInput, type TextInputProps } from "react-native";
import { useTheme } from "../ui/theme";
import { fontFamily, radius, space, type } from "../ui/tokens";

export function Field(props: TextInputProps) {
  const { colors } = useTheme();
  return (
    <TextInput
      autoCorrect={false}
      placeholderTextColor={colors.textMuted}
      {...props}
      style={[styles.input, type.body, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
    />
  );
}

const styles = StyleSheet.create({
  input: { borderWidth: 2, borderRadius: radius.md, padding: space.lg, fontFamily },
});
