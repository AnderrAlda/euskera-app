// El widget «Bidea» en iOS (P65): racha, meta del día y Pottok. expo-widgets compila la función marcada con
// 'widget' aparte, dentro de la extensión: no puede usar nada de fuera de la función (ni constantes del archivo,
// ni hooks, ni módulos de la app). Todo llega por props, ya escrito (snapshot.ts). Los colores son los de ui/tokens.ts.
import { HStack, Image, ProgressView, Spacer, Text, VStack } from "@expo/ui/swift-ui";
import { accessibilityElement, accessibilityLabel, containerBackground, font, foregroundStyle, frame, tint, widgetURL } from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";
import type { WidgetProps } from "./snapshot";

function Bidea(props: WidgetProps, env: WidgetEnvironment) {
  "widget";
  const dark = env.colorScheme === "dark";
  const bg = dark ? "#11161a" : "#f4efe6";
  const text = dark ? "#eef2f4" : "#1c1b19";
  const muted = dark ? "#aab6bd" : "#59544b";
  const accent = props.done ? (dark ? "#6fcfb4" : "#1e6b57") : dark ? "#7cc0e0" : "#16506e";
  const wide = env.widgetFamily === "systemMedium";
  return (
    <VStack
      alignment="leading"
      spacing={6}
      modifiers={[containerBackground(bg, "widget"), widgetURL("euskera:///"), accessibilityElement("ignore"), accessibilityLabel(props.label)]}
    >
      <HStack spacing={8}>
        {props.mascot ? <Image uiImage={props.mascot} modifiers={[frame({ width: wide ? 44 : 32, height: wide ? 44 : 32 })]} /> : null}
        <Text modifiers={[font({ size: wide ? 34 : 28, weight: "bold", design: "rounded" }), foregroundStyle(accent)]}>{props.streak}</Text>
        <Spacer />
      </HStack>
      <Text modifiers={[font({ size: 13, weight: "semibold" }), foregroundStyle(text)]}>{props.streakLabel}</Text>
      <ProgressView value={props.progress} modifiers={[tint(accent)]} />
      <Text modifiers={[font({ size: 12 }), foregroundStyle(muted)]}>{wide ? `${props.goal} · ${props.status}` : props.status}</Text>
    </VStack>
  );
}

export default createWidget<WidgetProps>("Bidea", Bidea);
