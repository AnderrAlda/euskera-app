// localStorage respaldado por SQLite en nativo (en web no hace nada): lo usan las respuestas del onboarding.
import "expo-sqlite/localStorage/install";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { packs } from "../course/updates";
import { ProgressProvider } from "../progress/ProgressProvider";
import { useTheme } from "../ui/theme";

export default function RootLayout() {
  const { scheme, colors } = useTheme();
  // Al abrirse, busca paquetes publicados nuevos (P46). Sin la variable, la app usa solo el paquete incluido.
  useEffect(() => {
    const url = process.env.EXPO_PUBLIC_PACKS_URL;
    if (url) void packs.refresh(url.replace(/\/+$/, ""));
  }, []);
  return (
    <ProgressProvider>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
    </ProgressProvider>
  );
}
