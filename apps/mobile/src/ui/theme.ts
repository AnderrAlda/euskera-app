import { useEffect, useState } from "react";
import { AccessibilityInfo, useColorScheme } from "react-native";
import { useSettings } from "../settings/settings";
import { colors, type Palette, type Scheme } from "./tokens";

/** El tema elegido en los ajustes (P20) o, por defecto, el del sistema. */
export function useTheme(): { scheme: Scheme; colors: Palette } {
  const system = useColorScheme();
  const { theme } = useSettings();
  const scheme: Scheme = theme === "system" ? (system === "dark" ? "dark" : "light") : theme;
  return { scheme, colors: colors[scheme] };
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let vivo = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => vivo && setReduced(v));
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    return () => {
      vivo = false;
      sub.remove();
    };
  }, []);
  return reduced;
}
