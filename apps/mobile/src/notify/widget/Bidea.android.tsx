// El widget «Bidea» en Android (P65). Mismas reglas que Bidea.ios.tsx: nada de fuera de la función. En Android solo
// valen algunos componentes de Compose (Column, Row, Text, Image, LinearProgressIndicator, Spacer) y modificadores
// de tamaño, fondo y relleno; el entorno solo trae `colorScheme`.
import { Column, Image, LinearProgressIndicator, Row, Spacer, Text } from "@expo/ui/jetpack-compose";
import { background, cornerRadius, fillMaxSize, fillMaxWidth, paddingAll, size, width } from "@expo/ui/jetpack-compose/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";
import type { WidgetProps } from "./snapshot";

function Bidea(props: WidgetProps, env: WidgetEnvironment) {
  "widget";
  const dark = env.colorScheme === "dark";
  const bg = dark ? "#11161a" : "#f4efe6";
  const text = dark ? "#eef2f4" : "#1c1b19";
  const muted = dark ? "#aab6bd" : "#59544b";
  const accent = props.done ? (dark ? "#6fcfb4" : "#1e6b57") : dark ? "#7cc0e0" : "#16506e";
  return (
    <Column verticalArrangement={{ spacedBy: 6 }} modifiers={[fillMaxSize(), background(bg), cornerRadius(20), paddingAll(14)]}>
      <Row verticalAlignment="center">
        {props.mascot ? <Image source={{ uri: props.mascot }} contentDescription="Pottok" modifiers={[size(36, 36)]} /> : null}
        <Spacer modifiers={[width(8)]} />
        <Text color={accent} style={{ fontSize: 30, fontWeight: "bold" }}>{props.streak}</Text>
      </Row>
      <Text color={text} style={{ fontSize: 14, fontWeight: "600" }}>{props.streakLabel}</Text>
      <LinearProgressIndicator progress={props.progress} color={accent} trackColor={muted} modifiers={[fillMaxWidth()]} />
      <Text color={muted} style={{ fontSize: 12 }} maxLines={2}>{`${props.goal} · ${props.status}`}</Text>
    </Column>
  );
}

export default createWidget<WidgetProps>("Bidea", Bidea);
