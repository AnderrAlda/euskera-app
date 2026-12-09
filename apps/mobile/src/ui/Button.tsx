import { Pressable, StyleSheet } from "react-native";
import { Text } from "./Text";
import { useTheme } from "./theme";
import { radius, space } from "./tokens";

type Props = {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary";
  disabled?: boolean;
  eu?: boolean;
  testID?: string;
  /** Para el lector de pantalla, cuando el texto visible se repite (p. ej. un botón por unidad). */
  accessibilityLabel?: string;
};

export function Button({ label, onPress, variant = "primary", disabled = false, eu, testID, accessibilityLabel }: Props) {
  const { colors } = useTheme();
  const primary = variant === "primary";
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityLanguage={eu ? "eu" : undefined}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed, focused }: { pressed: boolean; focused?: boolean }) => [
        styles.base,
        {
          backgroundColor: disabled ? colors.surface : primary ? colors.primary : colors.bg,
          borderColor: disabled ? colors.border : primary ? colors.primary : colors.border,
          opacity: pressed ? 0.8 : 1,
        },
        pressed && { transform: [{ scale: 0.98 }] },
        focused && { outlineColor: colors.focus, outlineWidth: 3, outlineStyle: "solid", outlineOffset: 2 },
      ]}
    >
      <Text
        variant="label"
        eu={eu}
        color={disabled ? "textMuted" : primary ? "onPrimary" : "primary"}
        style={styles.label}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    borderWidth: 2,
    borderRadius: radius.md,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  label: { textAlign: "center" },
});
