import { Text as RNText, type TextProps } from "react-native";
import { useTheme } from "./theme";
import { type ColorToken, fontFamily, type TypeVariant, type } from "./tokens";

type Props = TextProps & { variant?: TypeVariant; color?: ColorToken; eu?: boolean };

export function Text({ variant = "body", color = "text", eu, style, ...rest }: Props) {
  const { colors } = useTheme();
  // react-native-web reenvía `lang` pero no accessibilityLanguage; RN no tipa `lang`.
  const idioma = eu ? ({ accessibilityLanguage: "eu", lang: "eu" } as object) : null;
  return <RNText {...idioma} {...rest} style={[type[variant], { fontFamily, color: colors[color] }, style]} />;
}
