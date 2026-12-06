// Pantalla de muestra del sistema de diseño: usa cada componente y cada rol de color.
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { nombres } from "../ui/nombres";
import { ProgressBar } from "../ui/ProgressBar";
import { Text } from "../ui/Text";
import { useTheme } from "../ui/theme";
import { space } from "../ui/tokens";

export default function Muestra() {
  const { colors } = useTheme();
  const [elegida, setElegida] = useState<"kaixo" | "agur">("kaixo");
  const [progreso, setProgreso] = useState(0.25);

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.content}>
      <Text variant="title" accessibilityRole="header">Sistema de diseño</Text>
      <Text>Texto de cuerpo en castellano. Se escala con el tamaño de letra del sistema y se reparte en varias líneas sin cortarse.</Text>
      <Text variant="caption" color="textMuted">Texto secundario para apoyos y aclaraciones.</Text>

      <Text variant="heading">Euskera</Text>
      <Text eu>Egun on, zer moduz zaude?</Text>
      <Text eu variant="label">Eskerrik asko!</Text>

      <Text variant="heading">Tarjetas</Text>
      <Card selected={elegida === "kaixo"} onPress={() => setElegida("kaixo")} testID="tarjeta-kaixo" accessibilityLabel="Kaixo">
        <Text eu>Kaixo</Text>
        <Text variant="caption" color="textMuted">hola</Text>
      </Card>
      <Card selected={elegida === "agur"} onPress={() => setElegida("agur")} testID="tarjeta-agur" accessibilityLabel="Agur">
        <Text eu>Agur</Text>
        <Text variant="caption" color="textMuted">adiós</Text>
      </Card>

      <Text variant="heading">Botones</Text>
      <Button label="Jarraitu" eu variant="primary" onPress={() => {}} />
      <Button label="Saltatu" eu variant="secondary" onPress={() => {}} />
      <Button label="No disponible" disabled onPress={() => {}} />

      <Text variant="heading">Progreso</Text>
      <ProgressBar value={progreso} accessibilityLabel="Progreso de la lección" />
      <Button
        testID="avanzar"
        label="Avanzar"
        variant="secondary"
        onPress={() => setProgreso((p) => (p >= 1 ? 0 : Math.min(1, p + 0.25)))}
      />

      <Text variant="heading">Estados</Text>
      <Text color="success">Correcto. Bien hecho.</Text>
      <Text color="danger">Incorrecto. Revisa la respuesta.</Text>

      <Text variant="heading">Mecánicas</Text>
      <Card>
        {Object.values(nombres).map((n) => (
          <Text key={n}>{n}</Text>
        ))}
      </Card>
      <View style={{ height: space.xl }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.xl, gap: space.md },
});
