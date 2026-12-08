// localStorage respaldado por SQLite en nativo (en web no hace nada): lo usan las respuestas del onboarding.
import "expo-sqlite/localStorage/install";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ProgressProvider } from "../progress/ProgressProvider";
import { useTheme } from "../ui/theme";

export default function RootLayout() {
  const { scheme, colors } = useTheme();
  return (
    <ProgressProvider>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
    </ProgressProvider>
  );
}
