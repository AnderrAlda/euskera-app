import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "./theme";
import { radius, space } from "./tokens";

type Props = {
  children: ReactNode;
  onPress?: () => void;
  selected?: boolean;
  testID?: string;
  accessibilityLabel?: string;
};

export function Card({ children, onPress, selected = false, testID, accessibilityLabel }: Props) {
  const { colors } = useTheme();
  const base = {
    backgroundColor: colors.surface,
    borderColor: selected ? colors.primary : colors.border,
    borderWidth: selected ? 3 : 2,
  };
  if (!onPress) {
    return (
      <View testID={testID} style={[styles.card, base]}>
        {children}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed, focused }: { pressed: boolean; focused?: boolean }) => [
        styles.card,
        base,
        pressed && { opacity: 0.8 },
        focused && { outlineColor: colors.focus, outlineWidth: 3, outlineStyle: "solid", outlineOffset: 2 },
      ]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { minHeight: 48, borderRadius: radius.md, padding: space.lg },
});
