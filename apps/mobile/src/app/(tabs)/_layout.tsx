import { Redirect } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { useSyncExternalStore } from "react";
import { hasOnboarded, subscribe } from "../../onboarding/answers";
import { useTheme } from "../../ui/theme";
import { fontFamily } from "../../ui/tokens";

export default function TabsLayout() {
  const { colors } = useTheme();
  // En la exportación web estática el HTML se genera sin localStorage: ahí se pinta el camino y, al hidratar,
  // el cliente decide. Sin las respuestas del onboarding, el usuario empieza por la bienvenida.
  const onboarded = useSyncExternalStore(subscribe, () => hasOnboarded(), () => true);
  if (!onboarded) return <Redirect href="/bienvenida" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarLabelStyle: { fontFamily },
        tabBarIcon: () => null,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Camino" }} />
      <Tabs.Screen name="practica" options={{ title: "Práctica" }} />
      <Tabs.Screen name="misiones" options={{ title: "Misiones" }} />
      <Tabs.Screen name="tienda" options={{ title: "Tienda" }} />
      <Tabs.Screen name="perfil" options={{ title: "Perfil" }} />
    </Tabs>
  );
}
