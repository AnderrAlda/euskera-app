// Ficha tocable de los ejercicios de fichas y parejas. Es un botón con su nombre para el lector de pantalla.
// Con `toggle` es un interruptor (`aria-pressed`): `selected` y `used` se anuncian como pulsados.
// `used` es una ficha del banco que ya está en la respuesta: sigue en su sitio (no se pierde el foco) y apagada.
import { Pressable, StyleSheet } from "react-native";
import { Text } from "../ui/Text";
import { useTheme } from "../ui/theme";
import { radius, space } from "../ui/tokens";

type Props = {
  label: string;
  onPress?: () => void;
  state?: "idle" | "selected" | "used" | "done" | "wrong";
  toggle?: boolean;
  eu?: boolean;
  testID?: string;
  accessibilityLabel?: string;
};

export function Tile({ label, onPress, state = "idle", toggle, eu, testID, accessibilityLabel }: Props) {
  const { colors } = useTheme();
  const disabled = !onPress || state === "done";
  const border = { idle: colors.border, selected: colors.primary, used: colors.track, done: colors.success, wrong: colors.danger }[state];
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityLanguage={eu ? "eu" : undefined}
      aria-pressed={toggle ? state === "selected" || state === "used" : undefined}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed, focused }: { pressed: boolean; focused?: boolean }) => [
        styles.tile,
        { backgroundColor: colors.surface, borderColor: border, borderWidth: state === "idle" ? 2 : 3 },
        state === "done" && { opacity: 0.6 },
        state === "used" && { backgroundColor: colors.track },
        pressed && { opacity: 0.8 },
        focused && { outlineColor: colors.focus, outlineWidth: 3, outlineStyle: "solid", outlineOffset: 2 },
      ]}
    >
      <Text eu={eu} color={state === "wrong" ? "danger" : "text"} style={state === "used" && { opacity: 0 }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { minHeight: 48, minWidth: 48, justifyContent: "center", alignItems: "center", paddingHorizontal: space.md, borderRadius: radius.md },
});
