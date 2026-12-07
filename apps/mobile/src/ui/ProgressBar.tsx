import { useEffect, useState } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { useReducedMotion, useTheme } from "./theme";
import { radius } from "./tokens";

type Props = { value: number; accessibilityLabel: string };

export function ProgressBar({ value, accessibilityLabel }: Props) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const clamped = Math.min(1, Math.max(0, value));
  const now = Math.round(clamped * 100);
  const [anim] = useState(() => new Animated.Value(clamped));

  useEffect(() => {
    if (reduced) anim.setValue(clamped);
    else Animated.timing(anim, { toValue: clamped, duration: 300, useNativeDriver: false }).start();
  }, [anim, clamped, reduced]);

  const width = anim.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] });
  const a11y = { "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": now };
  return (
    <View
      {...a11y}
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now }}
      style={[styles.track, { backgroundColor: colors.track }]}
    >
      <Animated.View testID="progress-fill" style={[styles.fill, { width, backgroundColor: colors.primary }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 12, borderRadius: radius.sm, overflow: "hidden" },
  fill: { height: "100%", borderRadius: radius.sm },
});
