import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "./theme";
import { radius, space } from "./tokens";

type Props = {
  children: ReactNode;
  onPress?: () => void;
  selected?: boolean;
  eu?: boolean;
  testID?: string;
};

export function Card({ children, onPress, selected = false, eu, testID }: Props) {
  const { colors } = useTheme();
  const base = {
    backgroundColor: colors.surface,
    borderColor: selected ? colors.primary : colors.border,
    borderWidth: selected ? 3 : 2,
    padding: selected ? space.lg - 1 : space.lg,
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
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLanguage={eu ? "eu" : undefined}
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
  card: { minHeight: 48, borderRadius: radius.md },
});
