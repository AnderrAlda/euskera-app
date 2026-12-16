// localStorage respaldado por SQLite en nativo (en web no hace nada): lo usan las respuestas del onboarding.
import "expo-sqlite/localStorage/install";
import { useFonts } from "expo-font";
import { Stack, usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { Platform } from "react-native";
import { packs } from "../course/updates";
import { ReminderSync } from "../notify/ReminderSync";
import { WidgetSync } from "../notify/widget/WidgetSync";
import { PremiumSync } from "../premium/PremiumSync";
import { ProgressProvider } from "../progress/ProgressProvider";
import { fuentes } from "../ui/fonts";
import { useTheme } from "../ui/theme";
import { titulo } from "../ui/titulo";

export default function RootLayout() {
  const { scheme, colors } = useTheme();
  const pathname = usePathname();
  // En web, cada pantalla da su título al documento (WCAG 2.4.2, P81).
  useEffect(() => {
    if (Platform.OS === "web") document.title = titulo(pathname);
  }, [pathname]);
  // Al abrirse, busca paquetes publicados nuevos (P46). Sin la variable, la app usa solo el paquete incluido.
  useEffect(() => {
    const url = process.env.EXPO_PUBLIC_PACKS_URL;
    if (url) void packs.refresh(url.replace(/\/+$/, ""));
  }, []);
  // La tipografía de la marca: sin ella no se pinta nada (si falla, sigue con la del sistema).
  const [fontsLoaded, fontError] = useFonts(fuentes);
  if (!fontsLoaded && !fontError) return null;
  return (
    <ProgressProvider>
      <ReminderSync />
      <WidgetSync />
      <PremiumSync />
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
    </ProgressProvider>
  );
}
