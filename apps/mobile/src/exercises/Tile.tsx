// Ficha tocable de los ejercicios de fichas y parejas. Es un botón con su nombre para el lector de pantalla:
// `selected` se anuncia como pulsado y una ficha emparejada queda deshabilitada.
import { Pressable, StyleSheet } from "react-native";
import { Text } from "../ui/Text";
import { useTheme } from "../ui/theme";
import { radius, space } from "../ui/tokens";

type Props = {
  label: string;
  onPress?: () => void;
  state?: "idle" | "selected" | "done" | "wrong";
  eu?: boolean;
  testID?: string;
  accessibilityLabel?: string;
};

export function Tile({ label, onPress, state = "idle", eu, testID, accessibilityLabel }: Props) {
  const { colors } = useTheme();
  const disabled = !onPress || state === "done";
  const border = { idle: colors.border, selected: colors.primary, done: colors.success, wrong: colors.danger }[state];
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityLanguage={eu ? "eu" : undefined}
      aria-pressed={state === "selected"}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed, focused }: { pressed: boolean; focused?: boolean }) => [
        styles.tile,
        { backgroundColor: colors.surface, borderColor: border, borderWidth: state === "idle" ? 2 : 3 },
        state === "done" && { opacity: 0.6 },
        pressed && { opacity: 0.8 },
        focused && { outlineColor: colors.focus, outlineWidth: 3, outlineStyle: "solid", outlineOffset: 2 },
      ]}
    >
      <Text eu={eu} color={state === "wrong" ? "danger" : "text"}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { minHeight: 48, minWidth: 48, justifyContent: "center", alignItems: "center", paddingHorizontal: space.md, borderRadius: radius.md },
});
