// /leccion/<unidad>/<lección>: busca la lección en el paquete vigente (el incluido o uno
// descargado, ver course/updates.ts) y la ejecuta.
import { useLocalSearchParams } from "expo-router";
import { StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { bundled } from "../../../course/bundled";
import { usePinnedPack } from "../../../course/updates";
import { sentenceAudio } from "../../../audio/player";
import { playableWith } from "../../../exercises";
import { LessonScreen } from "../../../lesson/LessonScreen";
import { Text } from "../../../ui/Text";
import { space } from "../../../ui/tokens";

// Con la exportación web estática, cada lección del paquete incluido tiene su página.
export function generateStaticParams() {
  return bundled.ok ? bundled.pack.units.flatMap((u) => u.lessons.map((l) => ({ unit: u.id, lesson: l.id }))) : [];
}

export default function Leccion() {
  const { unit, lesson } = useLocalSearchParams<{ unit: string; lesson: string }>();
  // La lección sigue con el paquete con el que empezó aunque llegue uno nuevo a mitad.
  const pack = usePinnedPack();
  const found = pack?.units.find((u) => u.id === unit)?.lessons.find((l) => l.id === lesson);

  if (!pack || !found || !found.exercises.some(playableWith(sentenceAudio(pack)))) {
    return (
      <SafeAreaView style={styles.center}>
        <Text testID="lesson-missing" variant="heading" accessibilityRole="alert">
          Esta lección aún no se puede hacer.
        </Text>
      </SafeAreaView>
    );
  }
  return <LessonScreen key={`${pack.version}/${unit}/${lesson}`} pack={pack} unitId={unit} lesson={found} />;
}

const styles = StyleSheet.create({ center: { flex: 1, justifyContent: "center", padding: space.xl } });
