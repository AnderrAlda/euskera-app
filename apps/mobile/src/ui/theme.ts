import { useEffect, useState } from "react";
import { AccessibilityInfo, useColorScheme } from "react-native";
import { colors, type Palette, type Scheme } from "./tokens";

export function useTheme(): { scheme: Scheme; colors: Palette } {
  const scheme: Scheme = useColorScheme() === "dark" ? "dark" : "light";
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
